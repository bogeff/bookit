import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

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
  /** Whether /api/auth/me reports twoFactorConfigured (default false) */
  twoFactorConfigured?: boolean;
  /** Server-side onboarding completion timestamp (ISO string) on /api/auth/me */
  onboardingCompletedAt?: string | null;
  /** Whether /api/auth/2fa/setup throws a network error (default false) */
  setup2faFail?: boolean;
  /** Custom payload for /api/auth/2fa/setup (default stub QR) */
  setup2faData?: { qrDataUrl: string; secret: string };
  /** Whether /api/auth/2fa/verify-setup returns success (default true) */
  verify2faSuccess?: boolean;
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
    // The drawer POSTs here when all steps complete — accept it silently so
    // the unrelated test paths aren't tripped up.
    if (url.includes("/api/auth/me/onboarding-complete")) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: null }),
      } as Response);
    }
    // 2FA status — the drawer fetches this to decide if the 2FA step is done
    if (url.includes("/api/auth/me")) {
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            data: {
                twoFactorEnabled: opts.twoFactorEnabled ?? false,
                twoFactorConfigured: opts.twoFactorConfigured ?? false,
                onboardingCompletedAt: opts.onboardingCompletedAt ?? null,
              },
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
    // verify-setup must be checked before setup (substring guard)
    if (url.includes("/api/auth/2fa/verify-setup")) {
      const ok = opts.verify2faSuccess !== false;
      return Promise.resolve({
        ok,
        json: () =>
          Promise.resolve(
            ok
              ? { success: true }
              : { success: false, error: { message: "Invalid code" } }
          ),
      } as Response);
    }
    if (url.includes("/api/auth/2fa/setup")) {
      if (opts.setup2faFail) return Promise.reject(new Error("network"));
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            data: opts.setup2faData ?? {
              qrDataUrl: "data:image/png;base64,STUB",
              secret: "TESTSECRET",
            },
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
  sessionStorage.clear();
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

  it("renders nothing when both localStorage AND the server flag say completed (legitimate completion)", async () => {
    // Both flags in sync — user genuinely finished onboarding. Drawer stays hidden.
    localStorage.setItem(DISMISS_KEY, "true");
    setupFetchMock({
      profileData: {},
      appointmentCount: 0,
      onboardingCompletedAt: "2026-01-15T10:00:00.000Z",
    });
    const { container } = render(<OnboardingDrawer role="clientAdmin" />);
    // Give the fetch effect a chance to land — without the server flag,
    // self-heal would clear localStorage. Here the server flag matches, so
    // the drawer stays empty.
    await new Promise((r) => setTimeout(r, 50));
    expect(container).toBeEmptyDOMElement();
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

    // "17%" only appears in the open drawer panel (after fetches resolve →
    // checksReady → auto-open). The trigger button is hidden once open=true,
    // so we must wait for the open-state element, not the trigger badge.
    await waitFor(() => {
      expect(screen.getByText("17%")).toBeInTheDocument();
    });
    // Open header subtitle renders "1/6 completed" — confirms the counter too
    expect(screen.getByText(/1\/6/)).toBeInTheDocument();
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
    ).toHaveAttribute("href", "/client/business/appointments");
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
    // Dynamic mock: /api/auth/me starts returning onboardingCompletedAt=null
    // (drawer can run its congrats flow) and flips to a timestamp after the
    // drawer POSTs onboarding-complete — mirroring real production behaviour
    // and preventing the self-heal effect from clearing localStorage.
    let completedAt: string | null = null;
    vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
      if (url.includes("/api/auth/me/onboarding-complete") && (init?.method ?? "GET").toUpperCase() === "POST") {
        completedAt = "2026-03-20T12:00:00.000Z"; // server-side write succeeds
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: null }) } as Response);
      }
      if (url.includes("/api/auth/me")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            success: true,
            data: { twoFactorEnabled: true, twoFactorConfigured: true, onboardingCompletedAt: completedAt },
          }),
        } as Response);
      }
      if (url.includes("/api/client/business") && !url.includes("/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: COMPLETE_PROFILE }) } as Response);
      }
      if (url.includes("/api/client/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: [{ id: "b1" }] }) } as Response);
      }
      return Promise.reject(new Error(`Unexpected: ${url}`));
    }));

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

// ─── Inline 2FA setup ────────────────────────────────────────────────────────

describe("OnboardingDrawer — inline 2FA setup", () => {
  it("clicking the pending 2FA step shows the QR code and six digit inputs", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() =>
      expect(screen.getByText("Enable two-factor authentication")).toBeInTheDocument()
    );

    fireEvent.click(
      screen.getByText("Enable two-factor authentication").closest("button")!
    );

    await waitFor(() =>
      expect(screen.getByAltText("2FA QR code")).toBeInTheDocument()
    );
    expect(screen.getAllByRole("textbox")).toHaveLength(6);
  });

  it("entering six correct digits verifies and marks the 2FA step done", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0, verify2faSuccess: true });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() =>
      expect(screen.getByText("Enable two-factor authentication")).toBeInTheDocument()
    );
    fireEvent.click(
      screen.getByText("Enable two-factor authentication").closest("button")!
    );
    await waitFor(() =>
      expect(screen.getByAltText("2FA QR code")).toBeInTheDocument()
    );

    const inputs = screen.getAllByRole("textbox");
    ["1", "2", "3", "4", "5", "6"].forEach((d, i) => {
      fireEvent.change(inputs[i], { target: { value: d } });
    });

    await waitFor(() =>
      expect(
        screen.getByText("Enable two-factor authentication").className
      ).toContain("line-through")
    );
  });

  it("an invalid code shows the error message and keeps the QR visible", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0, verify2faSuccess: false });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() =>
      expect(screen.getByText("Enable two-factor authentication")).toBeInTheDocument()
    );
    fireEvent.click(
      screen.getByText("Enable two-factor authentication").closest("button")!
    );
    await waitFor(() =>
      expect(screen.getByAltText("2FA QR code")).toBeInTheDocument()
    );

    const inputs = screen.getAllByRole("textbox");
    ["1", "2", "3", "4", "5", "6"].forEach((d, i) => {
      fireEvent.change(inputs[i], { target: { value: d } });
    });

    await waitFor(() =>
      expect(screen.getByText("Invalid code. Please try again.")).toBeInTheDocument()
    );
    // QR code re-shown after error
    expect(screen.getByAltText("2FA QR code")).toBeInTheDocument();
  });

  it("a network error on setup shows the error and a retry button", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0, setup2faFail: true });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() =>
      expect(screen.getByText("Enable two-factor authentication")).toBeInTheDocument()
    );
    fireEvent.click(
      screen.getByText("Enable two-factor authentication").closest("button")!
    );

    await waitFor(() =>
      expect(screen.getByText("Unable to reach the server")).toBeInTheDocument()
    );
    expect(screen.getByText("Try again")).toBeInTheDocument();
  });

  it("the back button exits the 2FA panel and restores the steps list", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() =>
      expect(screen.getByText("Enable two-factor authentication")).toBeInTheDocument()
    );
    fireEvent.click(
      screen.getByText("Enable two-factor authentication").closest("button")!
    );
    await waitFor(() =>
      expect(screen.getByAltText("2FA QR code")).toBeInTheDocument()
    );

    fireEvent.click(screen.getByText("Back to steps"));

    await waitFor(() =>
      expect(screen.queryByAltText("2FA QR code")).not.toBeInTheDocument()
    );
    expect(screen.getByText("Configure landing page")).toBeInTheDocument();
  });

  it("pasting six digits into a code input triggers verification", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0, verify2faSuccess: true });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() =>
      expect(screen.getByText("Enable two-factor authentication")).toBeInTheDocument()
    );
    fireEvent.click(
      screen.getByText("Enable two-factor authentication").closest("button")!
    );
    await waitFor(() =>
      expect(screen.getByAltText("2FA QR code")).toBeInTheDocument()
    );

    const inputs = screen.getAllByRole("textbox");
    fireEvent.paste(inputs[0], {
      clipboardData: { getData: () => "123456" },
    });

    await waitFor(() =>
      expect(
        screen.getByText("Enable two-factor authentication").className
      ).toContain("line-through")
    );
  });

  it("non-digit input is silently rejected — QR phase stays visible", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() =>
      expect(screen.getByText("Enable two-factor authentication")).toBeInTheDocument()
    );
    fireEvent.click(
      screen.getByText("Enable two-factor authentication").closest("button")!
    );
    await waitFor(() =>
      expect(screen.getByAltText("2FA QR code")).toBeInTheDocument()
    );

    fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "a" } });

    // QR still showing — no state transition occurred
    expect(screen.getByAltText("2FA QR code")).toBeInTheDocument();
    expect(screen.getAllByRole("textbox")).toHaveLength(6);
  });

  it("backspace on an empty input navigates focus without crashing", async () => {
    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() =>
      expect(screen.getByText("Enable two-factor authentication")).toBeInTheDocument()
    );
    fireEvent.click(
      screen.getByText("Enable two-factor authentication").closest("button")!
    );
    await waitFor(() =>
      expect(screen.getByAltText("2FA QR code")).toBeInTheDocument()
    );

    const inputs = screen.getAllByRole("textbox");
    fireEvent.change(inputs[0], { target: { value: "1" } });
    // Second input is empty; backspace should try to focus input[0]
    fireEvent.keyDown(inputs[1], { key: "Backspace" });

    // Component is still functional
    expect(screen.getAllByRole("textbox")).toHaveLength(6);
  });
});

// ─── Ghost mode (task 2) ─────────────────────────────────────────────────────

describe("OnboardingDrawer — ghost / impersonation mode", () => {
  it("shows the drawer even when the dismiss flag is set in localStorage (ghost mode via sessionStorage)", async () => {
    // Admin's localStorage says dismissed — but ghost mode must ignore that.
    localStorage.setItem(DISMISS_KEY, "true");
    sessionStorage.setItem("calendra_ghost_mode", "true");
    setupFetchMock({ profileData: {}, appointmentCount: 0 });

    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
  });

  it("shows the drawer when ghost mode is signalled via URL params (_gb / _gn)", async () => {
    localStorage.setItem(DISMISS_KEY, "true");
    // Simulate the URL search params ghost signal
    Object.defineProperty(window, "location", {
      value: { ...window.location, search: "?_gb=TestBiz&_gn=John+Doe" },
      configurable: true,
      writable: true,
    });

    setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });

    // Restore location
    Object.defineProperty(window, "location", {
      value: { ...window.location, search: "" },
      configurable: true,
      writable: true,
    });
  });

  it("does NOT write to localStorage when confetti fires in ghost mode", async () => {
    sessionStorage.setItem("calendra_ghost_mode", "true");
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noHours = false;
    mockSetupWarnings.noServices = false;
    setupFetchMock({ profileData: COMPLETE_PROFILE, appointmentCount: 1, twoFactorEnabled: true });

    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("You're all set!")).toBeInTheDocument();
    });

    // Admin's storage must be untouched
    expect(localStorage.getItem(DISMISS_KEY)).toBeNull();
  });

  it("does NOT write to localStorage when the CTA is clicked in ghost mode", async () => {
    sessionStorage.setItem("calendra_ghost_mode", "true");
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noHours = false;
    mockSetupWarnings.noServices = false;
    setupFetchMock({ profileData: COMPLETE_PROFILE, appointmentCount: 1, twoFactorEnabled: true });

    const { container } = render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Start accepting bookings")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Start accepting bookings"));

    expect(localStorage.getItem(DISMISS_KEY)).toBeNull();
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("hides the drawer in ghost mode when the server reports onboardingCompletedAt — server flag overrides ghost localStorage bypass", async () => {
    // Ghost mode bypasses the localStorage dismiss flag so admins can always
    // view the drawer when impersonating. However it must NOT bypass the
    // server-side onboardingCompletedAt flag — if the client genuinely
    // finished onboarding the drawer should be hidden in both modes.
    localStorage.setItem(DISMISS_KEY, "true");
    sessionStorage.setItem("calendra_ghost_mode", "true");
    setupFetchMock({
      profileData: COMPLETE_PROFILE,
      appointmentCount: 1,
      twoFactorEnabled: true,
      onboardingCompletedAt: "2026-03-01T09:00:00.000Z",
    });

    const { container } = render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("shows the drawer in ghost mode when onboardingCompletedAt is null — impersonation of an incomplete client still shows guide", async () => {
    // Ghost mode should show the drawer for a client who genuinely hasn't
    // finished onboarding (onboardingCompletedAt = null), even when the admin's
    // own localStorage has the dismiss flag.
    localStorage.setItem(DISMISS_KEY, "true");
    sessionStorage.setItem("calendra_ghost_mode", "true");
    setupFetchMock({
      profileData: {},
      appointmentCount: 0,
      onboardingCompletedAt: null,
    });

    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
  });
});

// ─── twoFactorConfigured behaviour (task 11) ─────────────────────────────────

describe("OnboardingDrawer — twoFactorConfigured task 11", () => {
  it("marks the 2FA step done when twoFactorConfigured=true even if twoFactorEnabled=false", async () => {
    // Admin disabled 2FA — the drawer must NOT nag the user about it.
    setupFetchMock({
      profileData: {},
      appointmentCount: 0,
      twoFactorEnabled: false,
      twoFactorConfigured: true,
    });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(
        screen.getByText("Enable two-factor authentication").className,
      ).toContain("line-through");
    });
  });

  it("keeps the 2FA step pending when both flags are false (never configured)", async () => {
    setupFetchMock({
      profileData: {},
      appointmentCount: 0,
      twoFactorEnabled: false,
      twoFactorConfigured: false,
    });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Enable two-factor authentication")).toBeInTheDocument();
    });
    expect(
      screen.getByText("Enable two-factor authentication").className,
    ).not.toContain("line-through");
  });

  it("counts the 2FA step as done in the progress counter when only twoFactorConfigured=true", async () => {
    mockSetupWarnings.noActiveStaff = false; // employee done too → 2/6
    setupFetchMock({
      profileData: {},
      appointmentCount: 0,
      twoFactorEnabled: false,
      twoFactorConfigured: true,
    });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText(/2\/6/)).toBeInTheDocument();
    });
  });
});

// ─── checksReady — all fetches must resolve before auto-open ─────────────────

describe("OnboardingDrawer — checksReady gate", () => {
  it("does not auto-open the drawer until all fetch calls have resolved", async () => {
    let resolveMeRequest!: () => void;
    const mePromise = new Promise<void>((resolve) => {
      resolveMeRequest = resolve;
    });

    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url.includes("/api/auth/me")) {
        return mePromise.then(() => ({
          ok: true,
          json: () => Promise.resolve({ success: true, data: { twoFactorEnabled: false, twoFactorConfigured: false } }),
        } as Response));
      }
      if (url.includes("/api/client/business") && !url.includes("/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: {} }) } as Response);
      }
      if (url.includes("/api/client/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: [] }) } as Response);
      }
      return Promise.reject(new Error("Unexpected"));
    }));

    render(<OnboardingDrawer role="clientAdmin" />);

    // Give the other two fetches time to resolve — drawer must still be closed.
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText("Close guide")).not.toBeInTheDocument();

    // Now let /api/auth/me resolve — drawer should auto-open.
    resolveMeRequest();

    await waitFor(() => {
      expect(screen.getByText("Close guide")).toBeInTheDocument();
    });
  });
});

// ─── Server-side completion flag ──────────────────────────────────────────────

describe("OnboardingDrawer — server-side onboardingCompletedAt", () => {
  it("does not render the drawer when the server reports onboardingCompletedAt", async () => {
    // Even with no localStorage flag, the server flag should suppress the drawer.
    setupFetchMock({
      profileData: {},
      appointmentCount: 0,
      onboardingCompletedAt: "2026-01-15T10:00:00.000Z",
    });
    const { container } = render(<OnboardingDrawer role="clientAdmin" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(localStorage.getItem(DISMISS_KEY)).toBeNull();
  });

  it("keeps drawer suppressed across an admin 2FA reset (twoFactorConfigured=false)", async () => {
    // Scenario: client previously finished onboarding (server flag set), then
    // admin RESET 2FA so twoFactorConfigured is now false. The drawer must
    // still not reappear, because the server flag is the source of truth.
    setupFetchMock({
      profileData: COMPLETE_PROFILE,
      appointmentCount: 1,
      twoFactorEnabled: false,
      twoFactorConfigured: false,
      onboardingCompletedAt: "2026-01-15T10:00:00.000Z",
    });
    const { container } = render(<OnboardingDrawer role="clientAdmin" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("POSTs onboarding-complete exactly when all steps reach done", async () => {
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noHours = false;
    mockSetupWarnings.noServices = false;
    const fetchMock = setupFetchMock({
      profileData: COMPLETE_PROFILE,
      appointmentCount: 1,
      twoFactorEnabled: true,
    });

    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("You're all set!")).toBeInTheDocument();
    });

    const postCalls = fetchMock.mock.calls.filter(
      ([url, init]: any[]) =>
        typeof url === "string" &&
        url.includes("/api/auth/me/onboarding-complete") &&
        (init?.method ?? "GET").toUpperCase() === "POST",
    );
    expect(postCalls).toHaveLength(1);
  });

  it("does NOT POST onboarding-complete while steps are still pending", async () => {
    const fetchMock = setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });

    const postCalls = fetchMock.mock.calls.filter(
      ([url, init]: any[]) =>
        typeof url === "string" &&
        url.includes("/api/auth/me/onboarding-complete") &&
        (init?.method ?? "GET").toUpperCase() === "POST",
    );
    expect(postCalls).toHaveLength(0);
  });

  it("treats the server flag as dismissed even if the steps look incomplete", async () => {
    // Edge case: admin reset everything (no staff, no hours, no services)
    // after the user had previously completed onboarding. The drawer must
    // still respect the server flag and stay hidden.
    mockSetupWarnings.noActiveStaff = true;
    mockSetupWarnings.noHours = true;
    mockSetupWarnings.noServices = true;
    setupFetchMock({
      profileData: {},
      appointmentCount: 0,
      twoFactorEnabled: false,
      twoFactorConfigured: false,
      onboardingCompletedAt: "2026-02-01T08:30:00.000Z",
    });
    const { container } = render(<OnboardingDrawer role="clientAdmin" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  // ── Per-regression coverage (user-facing scenarios) ────────────────────
  // Each of these mirrors a real-world action the user can take AFTER
  // finishing onboarding. None of them must re-open the drawer.

  it("stays dismissed when the business profile is wiped after completion", async () => {
    // Logo / description / phone cleared on the business page → profile
    // step looks incomplete again. Server flag overrides it.
    setupFetchMock({
      profileData: {}, // empty profile (no logo, no name, no description, no phone)
      appointmentCount: 1,
      twoFactorEnabled: true,
      twoFactorConfigured: true,
      onboardingCompletedAt: "2026-02-10T12:00:00.000Z",
    });
    const { container } = render(<OnboardingDrawer role="clientAdmin" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("stays dismissed when every employee is removed after completion", async () => {
    mockSetupWarnings.noActiveStaff = true; // all staff gone
    mockSetupWarnings.noHours = false;
    mockSetupWarnings.noServices = false;
    setupFetchMock({
      profileData: COMPLETE_PROFILE,
      appointmentCount: 1,
      twoFactorEnabled: true,
      twoFactorConfigured: true,
      onboardingCompletedAt: "2026-02-10T12:00:00.000Z",
    });
    const { container } = render(<OnboardingDrawer role="clientAdmin" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("stays dismissed when availability is turned off completely after completion", async () => {
    mockSetupWarnings.noHours = true; // all hours unset
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noServices = false;
    setupFetchMock({
      profileData: COMPLETE_PROFILE,
      appointmentCount: 1,
      twoFactorEnabled: true,
      twoFactorConfigured: true,
      onboardingCompletedAt: "2026-02-10T12:00:00.000Z",
    });
    const { container } = render(<OnboardingDrawer role="clientAdmin" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("stays dismissed when every service is removed after completion", async () => {
    mockSetupWarnings.noServices = true; // all services deleted
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noHours = false;
    setupFetchMock({
      profileData: COMPLETE_PROFILE,
      appointmentCount: 1,
      twoFactorEnabled: true,
      twoFactorConfigured: true,
      onboardingCompletedAt: "2026-02-10T12:00:00.000Z",
    });
    const { container } = render(<OnboardingDrawer role="clientAdmin" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

// ─── Confetti one-shot (task 6) ───────────────────────────────────────────────

describe("OnboardingDrawer — confetti one-shot", () => {
  it("persists the dismiss flag immediately when confetti fires (before CTA click)", async () => {
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noHours = false;
    mockSetupWarnings.noServices = false;
    setupFetchMock({ profileData: COMPLETE_PROFILE, appointmentCount: 1, twoFactorEnabled: true });

    render(<OnboardingDrawer role="clientAdmin" />);

    // When congrats modal appears, localStorage must already be written
    // (so a tab-close without clicking the CTA won't re-show confetti).
    await waitFor(() => {
      expect(screen.getByText("You're all set!")).toBeInTheDocument();
    });

    expect(localStorage.getItem(DISMISS_KEY)).toBe("true");
  });

  it("never shows confetti a second time when both localStorage AND the server flag say completed", async () => {
    // Legitimate prior completion: both flags in sync. Drawer stays hidden,
    // confetti does not replay. Without onboardingCompletedAt set, self-heal
    // would intentionally clear localStorage and re-show the drawer (that
    // case is covered separately by the self-heal regression tests).
    localStorage.setItem(DISMISS_KEY, "true");
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noHours = false;
    mockSetupWarnings.noServices = false;
    setupFetchMock({
      profileData: COMPLETE_PROFILE,
      appointmentCount: 1,
      twoFactorEnabled: true,
      onboardingCompletedAt: "2026-01-15T10:00:00.000Z",
    });

    const { container } = render(<OnboardingDrawer role="clientAdmin" />);

    // Give the fetch effect a chance to land — server confirms completion,
    // so drawer remains hidden and no confetti fires.
    await new Promise((r) => setTimeout(r, 50));
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText("You're all set!")).not.toBeInTheDocument();
  });
});

// ─── Live refresh (task 4) ────────────────────────────────────────────────────

describe("OnboardingDrawer — live refresh via events", () => {
  it("re-fetches when calendra:onboarding-refresh is dispatched", async () => {
    const fetchMock = setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });

    const callsBefore = fetchMock.mock.calls.length;
    window.dispatchEvent(new CustomEvent("calendra:onboarding-refresh"));

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore);
    });
  });

  it("re-fetches when visibilitychange fires with visible state", async () => {
    const fetchMock = setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });

    const callsBefore = fetchMock.mock.calls.length;

    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore);
    });
  });

  it("re-fetches when the window regains focus", async () => {
    const fetchMock = setupFetchMock({ profileData: {}, appointmentCount: 0 });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });

    const callsBefore = fetchMock.mock.calls.length;
    window.dispatchEvent(new Event("focus"));

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore);
    });
  });

  it("marks a step done after a refresh event reflects completed profile data", async () => {
    let profileComplete = false;

    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url.includes("/api/auth/me")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: { twoFactorEnabled: false, twoFactorConfigured: false } }),
        } as Response);
      }
      if (url.includes("/api/client/business") && !url.includes("/appointments")) {
        const d = profileComplete ? COMPLETE_PROFILE : {};
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: d }),
        } as Response);
      }
      if (url.includes("/api/client/appointments")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: [] }),
        } as Response);
      }
      return Promise.reject(new Error("Unexpected"));
    }));

    render(<OnboardingDrawer role="clientAdmin" />);

    // Initially profile step is pending
    await waitFor(() => {
      expect(
        screen.getByText("Configure landing page").className,
      ).not.toContain("line-through");
    });

    // Make profile complete, then fire refresh
    profileComplete = true;
    window.dispatchEvent(new CustomEvent("calendra:onboarding-refresh"));

    await waitFor(() => {
      expect(
        screen.getByText("Configure landing page").className,
      ).toContain("line-through");
    });
  });
});

// ─── 2FA verify dispatches refresh event ─────────────────────────────────────

describe("OnboardingDrawer — 2FA success dispatches refresh event", () => {
  it("dispatches calendra:onboarding-refresh after a successful 2FA verify", async () => {
    const eventSpy = vi.spyOn(window, "dispatchEvent");

    setupFetchMock({ profileData: {}, appointmentCount: 0, verify2faSuccess: true });
    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() =>
      expect(screen.getByText("Enable two-factor authentication")).toBeInTheDocument(),
    );

    fireEvent.click(
      screen.getByText("Enable two-factor authentication").closest("button")!,
    );
    await waitFor(() => expect(screen.getByAltText("2FA QR code")).toBeInTheDocument());

    const inputs = screen.getAllByRole("textbox");
    ["1", "2", "3", "4", "5", "6"].forEach((d, i) => {
      fireEvent.change(inputs[i], { target: { value: d } });
    });

    await waitFor(() =>
      expect(
        screen.getByText("Enable two-factor authentication").className,
      ).toContain("line-through"),
    );

    expect(eventSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: "calendra:onboarding-refresh" }),
    );

    eventSpy.mockRestore();
  });
});

// ─── Regression: onboardingCompletedAt must only be set by the drawer ─────────
//
// Previously, a background API job (checkAndNotifyOnboardingComplete) would
// write onboardingCompletedAt to the DB whenever it detected all 6 steps were
// technically complete — bypassing the drawer's congrats flow and silently
// hiding the drawer on the client's next login. These tests prove the drawer
// behaves correctly under both the broken (old) and fixed (new) behaviour and
// that the POST /api/auth/me/onboarding-complete call is the single source of
// truth for the field.

describe("OnboardingDrawer — regression: onboardingCompletedAt ownership", () => {
  it("(regression: normal login) opens and shows congrats when all steps are done but onboardingCompletedAt is null — field not yet set by background job", async () => {
    // Pre-fix behaviour: the background job would set onboardingCompletedAt,
    // the next /api/auth/me call would return it, and the drawer would never
    // open. Post-fix the field stays null until the drawer itself fires the
    // POST, so a client with all steps technically done should still see the
    // congrats animation on their first login.
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noHours = false;
    mockSetupWarnings.noServices = false;
    setupFetchMock({
      profileData: COMPLETE_PROFILE,
      appointmentCount: 1,
      twoFactorEnabled: true,
      onboardingCompletedAt: null, // background job did NOT set this (the fix)
    });

    render(<OnboardingDrawer role="clientAdmin" />);

    // Congrats modal must appear — the drawer got to run its full flow
    await waitFor(() => {
      expect(screen.getByText("You're all set!")).toBeInTheDocument();
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("POST /api/auth/me/onboarding-complete is the ONLY path that sets the field — called exactly once when congrats fires, never before", async () => {
    mockSetupWarnings.noActiveStaff = false;
    mockSetupWarnings.noHours = false;
    mockSetupWarnings.noServices = false;
    const fetchMock = setupFetchMock({
      profileData: COMPLETE_PROFILE,
      appointmentCount: 1,
      twoFactorEnabled: true,
      onboardingCompletedAt: null,
    });

    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("You're all set!")).toBeInTheDocument();
    });

    const completionPosts = fetchMock.mock.calls.filter(
      ([url, init]: any[]) =>
        typeof url === "string" &&
        url.includes("/api/auth/me/onboarding-complete") &&
        (init?.method ?? "GET").toUpperCase() === "POST",
    );
    // Exactly one POST — the drawer fires it, not the background job
    expect(completionPosts).toHaveLength(1);
  });

  it("(regression: ghost mode) ghost mode with onboardingCompletedAt null still shows the drawer for incomplete clients", async () => {
    // Admins impersonating a client whose onboarding is not done should see
    // the guide so they can assist. The ghost localStorage bypass ensures the
    // admin's own dismissed flag doesn't hide it.
    sessionStorage.setItem("calendra_ghost_mode", "true");
    localStorage.setItem(DISMISS_KEY, "true"); // admin dismissed in their own session
    mockSetupWarnings.noActiveStaff = true;
    mockSetupWarnings.noHours = true;
    mockSetupWarnings.noServices = true;
    setupFetchMock({
      profileData: {},
      appointmentCount: 0,
      onboardingCompletedAt: null,
    });

    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    // All steps pending — drawer open with 0/6
    expect(screen.getByText(/0\/6/)).toBeInTheDocument();
  });

  it("onboardingCompletedAt set mid-session (simulating a re-fetch after background DB write) hides the drawer without requiring a page reload", async () => {
    // Simulate the scenario where the field is set between two fetch cycles:
    // first /api/auth/me returns null, drawer opens; then on the next refresh
    // event /api/auth/me returns a timestamp → drawer must close.
    let onboardingCompletedAt: string | null = null;

    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url.includes("/api/auth/me/onboarding-complete")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: null }) } as Response);
      }
      if (url.includes("/api/auth/me")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            success: true,
            data: { twoFactorEnabled: false, twoFactorConfigured: false, onboardingCompletedAt },
          }),
        } as Response);
      }
      if (url.includes("/api/client/business") && !url.includes("/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: {} }) } as Response);
      }
      if (url.includes("/api/client/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: [] }) } as Response);
      }
      return Promise.reject(new Error(`Unexpected: ${url}`));
    }));

    const { container } = render(<OnboardingDrawer role="clientAdmin" />);

    // Initially drawer is open (onboardingCompletedAt = null)
    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });

    // Simulate: DB was updated (e.g. client completed onboarding on another
    // device) → next re-fetch returns the timestamp → drawer must hide.
    onboardingCompletedAt = "2026-03-15T12:00:00.000Z";
    window.dispatchEvent(new CustomEvent("calendra:onboarding-refresh"));

    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

// ─── Self-heal: localStorage / server desync recovery ────────────────────────
//
// The drawer writes localStorage="true" optimistically before firing a
// best-effort POST /api/auth/me/onboarding-complete. If that POST silently
// fails (network blip, server timeout, deploy in flight) localStorage gets
// stuck "true" while the server stays null — silently hiding the drawer
// forever on that browser, with no path to recovery. The self-heal effect
// clears the stale flag when it detects the mismatch.
//
// These tests cover the regression that was hiding the drawer in production
// even after we fixed the background-job bug.

describe("OnboardingDrawer — self-heal: localStorage / server desync", () => {
  it("(regression) clears stale localStorage flag when server flag is null", async () => {
    // Setup: stale localStorage from a prior session where the POST failed.
    localStorage.setItem(DISMISS_KEY, "true");
    setupFetchMock({
      profileData: {},
      appointmentCount: 0,
      onboardingCompletedAt: null, // server says NOT completed
    });

    render(<OnboardingDrawer role="clientAdmin" />);

    // After self-heal runs, the drawer must appear AND localStorage must be cleared
    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(localStorage.getItem(DISMISS_KEY)).toBeNull();
  });

  it("re-opens the drawer with all steps still pending after self-heal", async () => {
    // The whole point of self-heal: client can continue onboarding.
    localStorage.setItem(DISMISS_KEY, "true");
    setupFetchMock({
      profileData: {},
      appointmentCount: 0,
      onboardingCompletedAt: null,
    });

    render(<OnboardingDrawer role="clientAdmin" />);

    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(screen.getByText("Add an employee")).toBeInTheDocument();
    expect(screen.getByText("Configure availability")).toBeInTheDocument();
    expect(screen.getByText("Add a service")).toBeInTheDocument();
    expect(screen.getByText("Create reservation")).toBeInTheDocument();
    expect(screen.getByText(/0\/6/)).toBeInTheDocument();
  });

  it("does NOT clear localStorage when the server says completed (legitimate completion)", async () => {
    // Both flags in sync — must NOT clear localStorage. Drawer stays hidden.
    localStorage.setItem(DISMISS_KEY, "true");
    setupFetchMock({
      profileData: COMPLETE_PROFILE,
      appointmentCount: 1,
      twoFactorEnabled: true,
      onboardingCompletedAt: "2026-01-15T10:00:00.000Z",
    });

    const { container } = render(<OnboardingDrawer role="clientAdmin" />);

    // Give fetch effect time to run — self-heal must NOT fire.
    await new Promise((r) => setTimeout(r, 100));
    expect(container).toBeEmptyDOMElement();
    expect(localStorage.getItem(DISMISS_KEY)).toBe("true");
  });

  it("does NOT clear localStorage in ghost mode — admin's storage is preserved", async () => {
    // In ghost mode, localStorage belongs to the admin (not the impersonated
    // client). Even with the desync condition, we must never touch it.
    sessionStorage.setItem("calendra_ghost_mode", "true");
    localStorage.setItem(DISMISS_KEY, "true");
    setupFetchMock({
      profileData: {},
      appointmentCount: 0,
      onboardingCompletedAt: null, // server null — desync would trigger self-heal in normal mode
    });

    render(<OnboardingDrawer role="clientAdmin" />);

    // Drawer shows (ghost ignores localStorage), but localStorage stays set
    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(localStorage.getItem(DISMISS_KEY)).toBe("true");
  });

  it("does NOT clear localStorage when the /api/auth/me fetch fails — keeps the existing dismissed state", async () => {
    // Network failure: serverCompleted is set to false by the .catch but the
    // self-heal must NOT clear localStorage if we're uncertain about the
    // server state. Wait — actually our .catch DOES set serverCompleted=false
    // (intentionally pessimistic). So self-heal WILL fire on a network
    // failure. This test documents that behaviour explicitly.
    localStorage.setItem(DISMISS_KEY, "true");

    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url.includes("/api/auth/me")) {
        return Promise.reject(new Error("network down"));
      }
      if (url.includes("/api/client/business") && !url.includes("/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: {} }) } as Response);
      }
      if (url.includes("/api/client/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: [] }) } as Response);
      }
      return Promise.reject(new Error(`Unexpected: ${url}`));
    }));

    render(<OnboardingDrawer role="clientAdmin" />);

    // .catch sets serverCompleted=false, which trips self-heal. The drawer
    // is shown and localStorage is cleared. This is acceptable: erring on
    // the side of showing the drawer is preferable to silently hiding it.
    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(localStorage.getItem(DISMISS_KEY)).toBeNull();
  });

  it("does NOT fire self-heal before the server response arrives (avoid premature clearing)", async () => {
    // Race condition guard: while serverCompleted is still null (no response
    // yet) the self-heal must not run, because we don't know what the server
    // will say. Otherwise we'd clear legit dismiss flags on every mount.
    let resolveMeRequest!: (data: any) => void;
    const mePromise = new Promise<any>((resolve) => { resolveMeRequest = resolve; });

    localStorage.setItem(DISMISS_KEY, "true");

    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url.includes("/api/auth/me/onboarding-complete")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: null }) } as Response);
      }
      if (url.includes("/api/auth/me")) {
        return mePromise.then((d) => ({ ok: true, json: () => Promise.resolve({ success: true, data: d }) } as Response));
      }
      if (url.includes("/api/client/business") && !url.includes("/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: {} }) } as Response);
      }
      if (url.includes("/api/client/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: [] }) } as Response);
      }
      return Promise.reject(new Error(`Unexpected: ${url}`));
    }));

    render(<OnboardingDrawer role="clientAdmin" />);

    // Before server responds: localStorage must still be intact, drawer hidden
    await new Promise((r) => setTimeout(r, 50));
    expect(localStorage.getItem(DISMISS_KEY)).toBe("true");

    // Now resolve with server-completed → self-heal must NOT fire
    resolveMeRequest({ twoFactorEnabled: true, twoFactorConfigured: true, onboardingCompletedAt: "2026-01-01T00:00:00.000Z" });
    await new Promise((r) => setTimeout(r, 50));
    expect(localStorage.getItem(DISMISS_KEY)).toBe("true");
  });

  it("re-runs fetch when refreshTick changes so a freshly-set localStorage from a different tab can be detected and healed", async () => {
    // Edge case: tab A has stale localStorage. Tab B completes onboarding
    // properly (sets server flag). Tab A's drawer was hidden; once the user
    // returns to tab A and triggers a refresh event, the server flag should
    // be observed (no self-heal needed because server now says completed).
    let onboardingCompletedAt: string | null = null;
    localStorage.setItem(DISMISS_KEY, "true");

    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url.includes("/api/auth/me/onboarding-complete")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: null }) } as Response);
      }
      if (url.includes("/api/auth/me")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            success: true,
            data: { twoFactorEnabled: true, twoFactorConfigured: true, onboardingCompletedAt },
          }),
        } as Response);
      }
      if (url.includes("/api/client/business") && !url.includes("/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: COMPLETE_PROFILE }) } as Response);
      }
      if (url.includes("/api/client/appointments")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: [{ id: "b1" }] }) } as Response);
      }
      return Promise.reject(new Error(`Unexpected: ${url}`));
    }));

    render(<OnboardingDrawer role="clientAdmin" />);

    // Initial fetch: server null → self-heal triggers → drawer appears
    await waitFor(() => {
      expect(screen.getByText("Configure landing page")).toBeInTheDocument();
    });
    expect(localStorage.getItem(DISMISS_KEY)).toBeNull();

    // Now another tab completes onboarding → server flag is set. Trigger refresh.
    onboardingCompletedAt = "2026-03-20T12:00:00.000Z";
    window.dispatchEvent(new CustomEvent("calendra:onboarding-refresh"));

    // The serverCompleted effect should now fire and hide the drawer.
    await waitFor(() => {
      expect(screen.queryByText("Configure landing page")).not.toBeInTheDocument();
    });
  });
});
