import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

// ─── Mocks ──────────────────────────────────────────────────────────────────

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
  noHours: true,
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
  onboardingStep1Desc: "Add a logo, description and phone number.",
  onboardingStep2: "Add an employee",
  onboardingStep2Desc: "Add a team member.",
  onboardingStep3: "Configure availability",
  onboardingStep3Desc: "Set working hours.",
  onboardingStep4: "Add a service",
  onboardingStep4Desc: "Define your offering.",
  onboardingStep5: "Create reservation",
  onboardingStep5Desc: "Add an appointment.",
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

interface ProfileData {
  name?: string;
  description?: string;
  logoUrl?: string | null;
  phone?: string;
  phone2?: string;
}

interface FetchOpts {
  profileData?: ProfileData;
  appointmentCount?: number;
  failProfile?: boolean;
  failBookings?: boolean;
  /** Whether /api/auth/me reports twoFactorEnabled (default false) */
  twoFactorEnabled?: boolean;
}

/** A complete profile that satisfies all four criteria. */
const COMPLETE_PROFILE: ProfileData = {
  name: "My Business",
  description: "A complete business description",
  logoUrl: "https://example.com/logo.png",
  phone: "+38970123456",
};

function setupFetchMock(opts: FetchOpts = {}) {
  const fetchMock = vi.fn((url: string) => {
    // 2FA status — the drawer fetches this to decide if the 2FA step is done
    if (url.includes("/api/auth/me")) {
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            data: { twoFactorEnabled: opts.twoFactorEnabled ?? false },
          }),
      } as Response);
    }
    if (url.includes("/api/client/business") && !url.includes("/appointments")) {
      if (opts.failProfile) return Promise.reject(new Error("network"));
      const d = opts.profileData ?? {};
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            data: {
              name: d.name ?? "",
              description: d.description ?? "",
              logoUrl: d.logoUrl ?? null,
              phone: d.phone ?? "",
              phone2: d.phone2 ?? "",
            },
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
  // All warnings start "on" (no hours, no staff, no services) — new business default
  mockSetupWarnings.noHours = true;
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
    const { container } = render(<OnboardingDrawer role="clientManager" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders for clientAdmin regardless of ghost mode (ghost mode allowed)", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);
    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
  });

  it("renders nothing when the dismiss flag is already in localStorage", async () => {
    localStorage.setItem(DISMISS_KEY, "true");
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    const { container } = render(<OnboardingDrawer role="clientAdmin" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

// ─── Panel display ──────────────────────────────────────────────────────────

describe("OnboardingDrawer — panel display", () => {
  it("auto-opens and lists all five steps when every task is pending", async () => {
    // noHours=true (default) → all five steps pending
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(screen.getByText("Add an employee")).toBeInTheDocument();
    expect(screen.getByText("Configure availability")).toBeInTheDocument();
    expect(screen.getByText("Add a service")).toBeInTheDocument();
    expect(screen.getByText("Create reservation")).toBeInTheDocument();
  });

  it("shows the progress counter for a partially complete setup (1/6)", async () => {
    mockSetupWarnings.noActiveStaff = false; // employee done → 1 of 6
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText(/1\/6/)).toBeInTheDocument();
    });
    expect(screen.getByText("17%")).toBeInTheDocument();
  });

  it("shows numbered counters on each step row", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    // Counters 1–5 must all appear in the DOM
    ["1", "2", "3", "4", "5"].forEach((n) =>
      expect(screen.getByText(n)).toBeInTheDocument()
    );
  });

  it("collapses to the trigger when 'Close guide' is clicked, and re-opens on trigger click", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Close guide")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Close guide"));
    expect(screen.queryByText("Close guide")).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Open setup guide"));
    expect(screen.getByText("Close guide")).toBeInTheDocument();
  });
});

// ─── Step completion detection ──────────────────────────────────────────────

describe("OnboardingDrawer — step completion", () => {
  it("marks the profile step done when logo, name, description and phone are all present", async () => {
    setupFetchMock({ profileData: COMPLETE_PROFILE, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(
        screen.getByText("Configure landing page").className
      ).toContain("line-through");
    });
  });

  it("keeps the profile step pending when the description is too short", async () => {
    setupFetchMock({ profileData: { description: "Hi" }, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(
      screen.getByText("Configure landing page").className
    ).not.toContain("line-through");
  });

  it("keeps the profile step pending when the logo is missing", async () => {
    setupFetchMock({
      profileData: {
        name: "My Business",
        description: "A long enough description",
        logoUrl: null,
        phone: "+38970123456",
      },
      appointmentCount: 0,
    });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(
      screen.getByText("Configure landing page").className
    ).not.toContain("line-through");
  });

  it("marks the availability step done when noHours is false", async () => {
    mockSetupWarnings.noHours = false;
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(
        screen.getByText("Configure availability").className
      ).toContain("line-through");
    });
  });

  it("marks the booking step done when at least one appointment exists", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 2 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Create reservation").className).toContain(
        "line-through"
      );
    });
  });

  it("derives employee, availability, and service steps from setup warnings", async () => {
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noHours = false;
    mockSetupWarnings.noServices = false;
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Add an employee").className).toContain(
        "line-through"
      );
    });
    expect(screen.getByText("Configure availability").className).toContain(
      "line-through"
    );
    expect(screen.getByText("Add a service").className).toContain(
      "line-through"
    );
  });
});

// ─── Step navigation ────────────────────────────────────────────────────────

describe("OnboardingDrawer — step navigation", () => {
  it("renders pending steps as links pointing to the correct pages", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });

    expect(
      screen.getByText("Configure landing page").closest("a")
    ).toHaveAttribute("href", "/client/business/profile");
    expect(
      screen.getByText("Add an employee").closest("a")
    ).toHaveAttribute("href", "/client/business/employees");
    expect(
      screen.getByText("Configure availability").closest("a")
    ).toHaveAttribute("href", "/client/config/availability");
    expect(
      screen.getByText("Add a service").closest("a")
    ).toHaveAttribute("href", "/client/config/services");
    expect(
      screen.getByText("Create reservation").closest("a")
    ).toHaveAttribute("href", "/client/business/bookings");
  });

  it("does not render completed steps as links", async () => {
    mockSetupWarnings.noActiveStaff = false; // employee done
    mockSetupWarnings.noHours = false;       // availability done
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Add an employee")).toBeInTheDocument();
    });
    expect(screen.getByText("Add an employee").closest("a")).toBeNull();
    expect(screen.getByText("Configure availability").closest("a")).toBeNull();
  });
});

// ─── Congratulations & permanent dismissal ──────────────────────────────────

describe("OnboardingDrawer — completion celebration", () => {
  it("shows the congratulations modal once every step is complete", async () => {
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noHours = false;
    mockSetupWarnings.noServices = false;
    // twoFactorEnabled: true so the 2FA step is also marked done (6/6)
    setupFetchMock({ profileData: COMPLETE_PROFILE, appointmentCount: 1, twoFactorEnabled: true });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("You're all set!")).toBeInTheDocument();
    });
    expect(screen.getByText("Start accepting bookings")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("writes the dismiss flag and hides everything when the CTA is clicked", async () => {
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noHours = false;
    mockSetupWarnings.noServices = false;
    // twoFactorEnabled: true so the 2FA step is also marked done (6/6)
    setupFetchMock({ profileData: COMPLETE_PROFILE, appointmentCount: 1, twoFactorEnabled: true });
    const { container } = render(<OnboardingDrawer role="clientAdmin" />);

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
      setupFetchMock({ profileData: {}, appointmentCount: 0 });
      render(<OnboardingDrawer role="clientAdmin" />);

      await waitFor(() => {
        expect(
          screen.getByText("Configure your landing page")
        ).toBeInTheDocument();
      });
      expect(screen.getByText("Add an employee")).toBeInTheDocument();
      expect(screen.getByText("Configure availability")).toBeInTheDocument();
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
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(
      screen.getByText("Configure landing page").className
    ).not.toContain("line-through");
  });

  it("treats a failed bookings fetch as a pending step", async () => {
    setupFetchMock({ profileData: {}, failBookings: true });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Create reservation")).toBeInTheDocument();
    });
    expect(
      screen.getByText("Create reservation").className
    ).not.toContain("line-through");
  });
});
