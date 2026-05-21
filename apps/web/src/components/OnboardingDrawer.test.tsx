import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

// ─── Mocks ──────────────────────────────────────────────────────────────────
// These must be declared before the component is imported so the module graph
// picks up the mocked versions.

// next/link → plain anchor so we can assert on href
vi.mock("next/link", () => ({
  default: ({ href, children, onClick, className }: any) => (
    <a href={href} onClick={onClick} className={className}>
      {children}
    </a>
  ),
}));

// next/navigation → stable pathname
const mockPathname = { value: "/client/dashboard" };
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname.value,
}));

// SetupWarningsContext → mutable stub (changed per test before render)
const mockSetupWarnings = {
  noHours: false,
  noActiveStaff: true,
  noServices: true,
};
vi.mock("@/contexts/SetupWarningsContext", () => ({
  useSetupWarnings: () => mockSetupWarnings,
}));

// LanguageContext → fixed English translations
const mockTranslations: Record<string, string> = {
  onboardingTitle: "Getting started",
  onboardingSubtitlePending: "completed",
  onboardingMandatory: "Required",
  onboardingStep1: "Configure landing page",
  onboardingStep1Desc: "Add a description.",
  onboardingStep2: "Add an employee",
  onboardingStep2Desc: "Add a team member.",
  onboardingStep3: "Add a service",
  onboardingStep3Desc: "Define your offering.",
  onboardingStep4: "Create reservation",
  onboardingStep4Desc: "Add an appointment.",
  onboardingCloseGuide: "Close guide",
  onboardingCongratsTitle: "You're all set!",
  onboardingCongratsDesc: "You completed setup.",
  onboardingCongratsBtn: "Start accepting bookings",
  onboardingExpandAria: "Open setup guide",
  onboardingCollapseAria: "Minimize",
};
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", setLang: vi.fn(), t: mockTranslations }),
}));

import OnboardingDrawer from "./OnboardingDrawer";

const DISMISS_KEY = "calendra_onboarding_dismissed_v1";

// ─── Fetch mock helper ──────────────────────────────────────────────────────

interface FetchOpts {
  profileDescription?: string;
  appointmentCount?: number;
  failProfile?: boolean;
  failBookings?: boolean;
}

function setupFetchMock(opts: FetchOpts = {}) {
  const fetchMock = vi.fn((url: string) => {
    if (url.includes("/api/client/business/profile")) {
      if (opts.failProfile) return Promise.reject(new Error("network"));
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            data: { description: opts.profileDescription ?? "" },
          }),
      } as Response);
    }
    if (url.includes("/api/client/appointments")) {
      if (opts.failBookings) return Promise.reject(new Error("network"));
      const count = opts.appointmentCount ?? 0;
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            data: Array.from({ length: count }, (_, i) => ({ id: `b${i}` })),
          }),
      } as Response);
    }
    return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  mockSetupWarnings.noHours = false;
  mockSetupWarnings.noActiveStaff = true;
  mockSetupWarnings.noServices = true;
  mockPathname.value = "/client/dashboard";
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ─── Visibility guards ──────────────────────────────────────────────────────

describe("OnboardingDrawer — visibility guards", () => {
  it("renders nothing for non-clientAdmin roles", () => {
    setupFetchMock();
    const { container } = render(
      <OnboardingDrawer role="clientManager" isGhostMode={false} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing in ghost (impersonation) mode", () => {
    setupFetchMock();
    const { container } = render(
      <OnboardingDrawer role="clientAdmin" isGhostMode={true} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when the dismiss flag is already in localStorage", async () => {
    localStorage.setItem(DISMISS_KEY, "true");
    setupFetchMock({ profileDescription: "", appointmentCount: 0 });
    const { container } = render(
      <OnboardingDrawer role="clientAdmin" isGhostMode={false} />
    );
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

// ─── Trigger + auto-open ────────────────────────────────────────────────────

describe("OnboardingDrawer — panel display", () => {
  it("auto-opens the panel and lists all four steps when tasks are pending", async () => {
    setupFetchMock({ profileDescription: "", appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(screen.getByText("Add an employee")).toBeInTheDocument();
    expect(screen.getByText("Add a service")).toBeInTheDocument();
    expect(screen.getByText("Create reservation")).toBeInTheDocument();
  });

  it("shows the progress counter for a partially complete setup", async () => {
    mockSetupWarnings.noActiveStaff = false; // employee done → 1/4
    setupFetchMock({ profileDescription: "", appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText(/1\/4/)).toBeInTheDocument();
    });
    expect(screen.getByText("25%")).toBeInTheDocument();
  });

  it("collapses to the trigger when 'Close guide' is clicked, and re-opens on trigger click", async () => {
    setupFetchMock({ profileDescription: "", appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText("Close guide")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Close guide"));
    expect(screen.queryByText("Close guide")).not.toBeInTheDocument();

    // Trigger button is still present — click it to re-open
    fireEvent.click(screen.getByLabelText("Open setup guide"));
    expect(screen.getByText("Close guide")).toBeInTheDocument();
  });
});

// ─── Step completion detection ──────────────────────────────────────────────

describe("OnboardingDrawer — step completion", () => {
  it("marks the profile step done when the description has at least 5 chars", async () => {
    setupFetchMock({ profileDescription: "Hello world", appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page").className).toContain(
        "line-through"
      );
    });
  });

  it("keeps the profile step pending when the description is too short", async () => {
    setupFetchMock({ profileDescription: "Hi", appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(screen.getByText("Configure landing page").className).not.toContain(
      "line-through"
    );
  });

  it("marks the booking step done when at least one appointment exists", async () => {
    setupFetchMock({ profileDescription: "", appointmentCount: 2 });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText("Create reservation").className).toContain(
        "line-through"
      );
    });
  });

  it("derives the employee and service steps from setup warnings", async () => {
    mockSetupWarnings.noActiveStaff = false; // employee done
    mockSetupWarnings.noServices = false; // service done
    setupFetchMock({ profileDescription: "", appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText("Add an employee").className).toContain(
        "line-through"
      );
    });
    expect(screen.getByText("Add a service").className).toContain(
      "line-through"
    );
  });
});

// ─── Step navigation ────────────────────────────────────────────────────────

describe("OnboardingDrawer — step navigation", () => {
  it("renders pending steps as links pointing to the correct pages", async () => {
    setupFetchMock({ profileDescription: "", appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });

    expect(
      screen.getByText("Configure landing page").closest("a")
    ).toHaveAttribute("href", "/client/business/profile");
    expect(screen.getByText("Add an employee").closest("a")).toHaveAttribute(
      "href",
      "/client/business/employees"
    );
    expect(screen.getByText("Add a service").closest("a")).toHaveAttribute(
      "href",
      "/client/config/services"
    );
    expect(screen.getByText("Create reservation").closest("a")).toHaveAttribute(
      "href",
      "/client/business/bookings"
    );
  });

  it("does not render completed steps as links", async () => {
    mockSetupWarnings.noActiveStaff = false; // employee step done
    setupFetchMock({ profileDescription: "", appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText("Add an employee")).toBeInTheDocument();
    });
    expect(screen.getByText("Add an employee").closest("a")).toBeNull();
  });
});

// ─── Congratulations & permanent dismissal ──────────────────────────────────

describe("OnboardingDrawer — completion celebration", () => {
  it("shows the congratulations modal once every step is complete", async () => {
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noServices = false;
    setupFetchMock({
      profileDescription: "A complete business description",
      appointmentCount: 1,
    });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText("You're all set!")).toBeInTheDocument();
    });
    expect(screen.getByText("Start accepting bookings")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("writes the dismiss flag and hides everything when the CTA is clicked", async () => {
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noServices = false;
    setupFetchMock({
      profileDescription: "A complete business description",
      appointmentCount: 1,
    });
    const { container } = render(
      <OnboardingDrawer role="clientAdmin" isGhostMode={false} />
    );

    await waitFor(() => {
      expect(screen.getByText("Start accepting bookings")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Start accepting bookings"));

    expect(localStorage.getItem(DISMISS_KEY)).toBe("true");
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

// ─── Translation fallbacks ──────────────────────────────────────────────────

describe("OnboardingDrawer — translation fallbacks", () => {
  it("falls back to built-in English strings when translation keys are missing", async () => {
    const saved = { ...mockTranslations };
    for (const key of Object.keys(mockTranslations)) delete mockTranslations[key];
    try {
      setupFetchMock({ profileDescription: "", appointmentCount: 0 });
      render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

      await waitFor(() => {
        expect(
          screen.getByText("Configure your landing page")
        ).toBeInTheDocument();
      });
      expect(screen.getByText("Add an employee")).toBeInTheDocument();
      expect(screen.getByText("Add a service")).toBeInTheDocument();
      expect(
        screen.getByText("Create your first reservation")
      ).toBeInTheDocument();
      expect(screen.getByText("Close guide")).toBeInTheDocument();
    } finally {
      Object.assign(mockTranslations, saved);
    }
  });
});

// ─── Resilience ─────────────────────────────────────────────────────────────

describe("OnboardingDrawer — resilience", () => {
  it("treats a failed profile fetch as a pending step", async () => {
    setupFetchMock({ failProfile: true, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(screen.getByText("Configure landing page").className).not.toContain(
      "line-through"
    );
  });

  it("treats a failed bookings fetch as a pending step", async () => {
    setupFetchMock({ profileDescription: "", failBookings: true });
    render(<OnboardingDrawer role="clientAdmin" isGhostMode={false} />);

    await waitFor(() => {
      expect(screen.getByText("Create reservation")).toBeInTheDocument();
    });
    expect(screen.getByText("Create reservation").className).not.toContain(
      "line-through"
    );
  });
});
