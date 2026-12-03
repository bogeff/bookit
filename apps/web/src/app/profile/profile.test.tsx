/**
 * Unit tests for the Two-factor authentication card on the profile page.
 *
 * The profile page renders one of three 2FA states depending on the flags
 * returned by GET /api/profile:
 *   1. enabled + configured  → blue "locked" notice (contact admin to change)
 *   2. !enabled + configured → blue "disabled by admin" notice (task 12)
 *   3. !configured           → inline QR setup flow (task 9)
 */

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

// ─── Context mocks ────────────────────────────────────────────────────────────

const mockT: Record<string, string> = {
  twoFactorTitle: "Two-factor authentication",
  twoFaConfiguredHelp: "Two-factor authentication is active on your account.",
  twoFaLockedNotice: "2FA is set up and cannot be changed. Contact the administrator to change this setting.",
  twoFaDisabledByAdminHelp: "Your two-factor authentication is currently turned off.",
  twoFaDisabledByAdminNotice: "2FA has been disabled by the administrator. If you want to turn it back on, please contact the administrator.",
  twoFaSetupHelp: "Add an extra layer of security to your account by enabling two-factor authentication.",
  twoFaNotSetUp: "Two-factor authentication is not set up.",
  twoFaSetupBtn: "Set up 2FA",
  onboardingEnterCode: "Enter the 6-digit code shown in your app",
  invalidCode: "Invalid code. Please try again.",
  somethingWentWrong: "Something went wrong",
  editProfile: "Edit profile",
  newPassword: "New password",
  leavePasswordEmpty: "Leave blank to keep current password.",
  enterNewPassword: "Enter new password",
  confirmNewPassword: "Confirm new password",
  confirmPassword: "Confirm password",
  saveChanges: "Save changes",
  clickToChangeAvatar: "Click to change avatar",
  passwordsDoNotMatch: "Passwords do not match",
  passwordTooShort: "Password must be at least 8 characters",
  profileSaved: "Saved!",
  roleClientAdmin: "Administrator",
  roleClientManager: "Manager",
  roleInternalAdmin: "Internal Admin",
  roleInternalManager: "Internal Manager",
  roleUser: "User",
};

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", setLang: vi.fn(), t: mockT }),
}));

import ProfilePage from "./page";

// ─── Helpers ──────────────────────────────────────────────────────────────────

interface MeStub {
  twoFactorEnabled: boolean;
  twoFactorConfigured?: boolean;
}

function stubProfile(me: MeStub) {
  vi.stubGlobal("fetch", vi.fn((url: string) => {
    if (url === "/api/profile") {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: {
            id: "u1",
            firstName: "John",
            lastName: "Doe",
            email: "john@example.com",
            role: "clientAdmin",
            ...me,
          },
        }),
      } as Response);
    }
    if (url === "/api/auth/2fa/setup") {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { qrDataUrl: "data:image/png;base64,STUB", secret: "TESTSECRET" },
        }),
      } as Response);
    }
    if (url === "/api/auth/2fa/verify-setup") {
      // Default: success; individual tests can override fetch after calling stubProfile.
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      } as Response);
    }
    return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
  }));
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ─── 2FA card state rendering ─────────────────────────────────────────────────

describe("ProfilePage — 2FA card states", () => {
  it("state 1: shows the blue locked notice when 2FA is enabled AND configured", async () => {
    stubProfile({ twoFactorEnabled: true, twoFactorConfigured: true });
    render(<ProfilePage />);

    await waitFor(() => {
      expect(
        screen.getByText(/2FA is set up and cannot be changed/i),
      ).toBeInTheDocument();
    });

    // Setup button and admin-disabled notice should NOT appear
    expect(screen.queryByRole("button", { name: /set up 2fa/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/disabled by the administrator/i)).not.toBeInTheDocument();
  });

  it("state 2: shows the blue admin-disabled notice when configured but NOT enabled (task 12)", async () => {
    stubProfile({ twoFactorEnabled: false, twoFactorConfigured: true });
    render(<ProfilePage />);

    const notice = await screen.findByText(/disabled by the administrator/i);
    expect(notice).toBeInTheDocument();

    // The notice must read as informational, not as a warning. On the tokens
    // that is `link`, and the thing it must not be is `warn`.
    const banner = notice.closest("div");
    expect(banner?.className).toMatch(/border-link\//);
    expect(banner?.className).toMatch(/bg-link\//);
    expect(banner?.className).not.toMatch(/warn/);
    expect(banner?.className).not.toMatch(/amber/);

    // Locked notice, setup button, and "not set up" helper must NOT appear.
    expect(screen.queryByText(/cannot be changed/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /set up 2fa/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Two-factor authentication is not set up.")).not.toBeInTheDocument();
  });

  it("state 3: shows the setup button when 2FA has never been configured", async () => {
    stubProfile({ twoFactorEnabled: false, twoFactorConfigured: false });
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /set up 2fa/i })).toBeInTheDocument();
    });

    expect(screen.queryByText(/cannot be changed/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/disabled by the administrator/i)).not.toBeInTheDocument();
  });

  it("state 3: shows 'not set up' helper text next to the setup button", async () => {
    stubProfile({ twoFactorEnabled: false, twoFactorConfigured: false });
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByText("Two-factor authentication is not set up.")).toBeInTheDocument();
    });
  });

  it("defaults to state 3 when twoFactorConfigured is absent from the API response", async () => {
    // Older API builds may not send twoFactorConfigured — should be treated as false.
    stubProfile({ twoFactorEnabled: false }); // twoFactorConfigured omitted
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /set up 2fa/i })).toBeInTheDocument();
    });
  });
});

// ─── 2FA setup flow ───────────────────────────────────────────────────────────

describe("ProfilePage — inline 2FA setup flow", () => {
  it("shows a loading spinner then a QR code after clicking 'Set up 2FA'", async () => {
    stubProfile({ twoFactorEnabled: false, twoFactorConfigured: false });
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /set up 2fa/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /set up 2fa/i }));

    await waitFor(() => {
      expect(screen.getByAltText("2FA QR code")).toBeInTheDocument();
    });
    // OTP inputs have inputMode="numeric" and maxLength=1 — distinct from the profile form fields.
    const otpInputs = document.querySelectorAll('input[inputmode="numeric"]');
    expect(otpInputs).toHaveLength(6);
  });

  it("shows an error when the setup endpoint fails", async () => {
    stubProfile({ twoFactorEnabled: false, twoFactorConfigured: false });

    // Override setup endpoint to fail
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url === "/api/profile") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: { id: "u1", firstName: "J", lastName: "D", email: "j@e.com", role: "clientAdmin", twoFactorEnabled: false, twoFactorConfigured: false } }) } as Response);
      }
      if (url === "/api/auth/2fa/setup") {
        return Promise.resolve({ ok: false, json: () => Promise.resolve({ success: false, error: { message: "Setup failed" } }) } as Response);
      }
      return Promise.reject(new Error(`Unexpected: ${url}`));
    }));

    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /set up 2fa/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /set up 2fa/i }));

    await waitFor(() => {
      expect(screen.getByText("Setup failed")).toBeInTheDocument();
    });

    // Setup button should be visible again (phase='idle')
    expect(screen.getByRole("button", { name: /set up 2fa/i })).toBeInTheDocument();
  });

  it("shows a generic error on network failure during setup", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url === "/api/profile") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: { id: "u1", firstName: "J", lastName: "D", email: "j@e.com", role: "clientAdmin", twoFactorEnabled: false, twoFactorConfigured: false } }) } as Response);
      }
      if (url === "/api/auth/2fa/setup") {
        return Promise.reject(new Error("Network"));
      }
      return Promise.reject(new Error(`Unexpected: ${url}`));
    }));

    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /set up 2fa/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /set up 2fa/i }));

    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    });
  });
});

// ─── 2FA verify outcomes ──────────────────────────────────────────────────────

describe("ProfilePage — 2FA verify outcomes", () => {
  async function renderAndOpenQR() {
    stubProfile({ twoFactorEnabled: false, twoFactorConfigured: false });
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /set up 2fa/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /set up 2fa/i }));
    await waitFor(() => expect(screen.getByAltText("2FA QR code")).toBeInTheDocument());
  }

  it("transitions to the locked state after a successful verify", async () => {
    // stubProfile already sets verify-setup to return success.
    await renderAndOpenQR();

    const inputs = Array.from(document.querySelectorAll('input[inputmode="numeric"]')) as HTMLInputElement[];
    ["1", "2", "3", "4", "5", "6"].forEach((d, i) => {
      fireEvent.change(inputs[i], { target: { value: d } });
    });

    await waitFor(() => {
      expect(
        screen.getByText(/2FA is set up and cannot be changed/i),
      ).toBeInTheDocument();
    });

    // QR code and setup button should be gone
    expect(screen.queryByAltText("2FA QR code")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /set up 2fa/i })).not.toBeInTheDocument();
  });

  it("dispatches calendra:onboarding-refresh after successful verify", async () => {
    const dispatchSpy = vi.spyOn(window, "dispatchEvent");

    await renderAndOpenQR();

    const inputs = Array.from(document.querySelectorAll('input[inputmode="numeric"]')) as HTMLInputElement[];
    ["1", "2", "3", "4", "5", "6"].forEach((d, i) => {
      fireEvent.change(inputs[i], { target: { value: d } });
    });

    await waitFor(() => {
      expect(
        screen.getByText(/2FA is set up and cannot be changed/i),
      ).toBeInTheDocument();
    });

    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: "calendra:onboarding-refresh" }),
    );

    dispatchSpy.mockRestore();
  });

  it("shows an error and keeps the QR visible when verify returns a failure", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url === "/api/profile") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: { id: "u1", firstName: "J", lastName: "D", email: "j@e.com", role: "clientAdmin", twoFactorEnabled: false, twoFactorConfigured: false } }) } as Response);
      }
      if (url === "/api/auth/2fa/setup") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: { qrDataUrl: "data:image/png;base64,STUB", secret: "SEC" } }) } as Response);
      }
      if (url === "/api/auth/2fa/verify-setup") {
        return Promise.resolve({ ok: false, json: () => Promise.resolve({ success: false, error: { message: "Wrong code" } }) } as Response);
      }
      return Promise.reject(new Error(`Unexpected: ${url}`));
    }));

    render(<ProfilePage />);
    await waitFor(() => expect(screen.getByRole("button", { name: /set up 2fa/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /set up 2fa/i }));
    await waitFor(() => expect(screen.getByAltText("2FA QR code")).toBeInTheDocument());

    const inputs = Array.from(document.querySelectorAll('input[inputmode="numeric"]')) as HTMLInputElement[];
    ["1", "2", "3", "4", "5", "6"].forEach((d, i) => {
      fireEvent.change(inputs[i], { target: { value: d } });
    });

    await waitFor(() => {
      expect(screen.getByText("Invalid code. Please try again.")).toBeInTheDocument();
    });

    // QR still visible — user can retry
    expect(screen.getByAltText("2FA QR code")).toBeInTheDocument();

    // OTP inputs are cleared
    const clearedInputs = Array.from(document.querySelectorAll('input[inputmode="numeric"]')) as HTMLInputElement[];
    clearedInputs.forEach((inp) => expect(inp.value).toBe(""));
  });

  it("shows a generic error and stays in QR phase on network failure during verify", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url === "/api/profile") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: { id: "u1", firstName: "J", lastName: "D", email: "j@e.com", role: "clientAdmin", twoFactorEnabled: false, twoFactorConfigured: false } }) } as Response);
      }
      if (url === "/api/auth/2fa/setup") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: { qrDataUrl: "data:image/png;base64,STUB", secret: "SEC" } }) } as Response);
      }
      if (url === "/api/auth/2fa/verify-setup") {
        return Promise.reject(new Error("Network error"));
      }
      return Promise.reject(new Error(`Unexpected: ${url}`));
    }));

    render(<ProfilePage />);
    await waitFor(() => expect(screen.getByRole("button", { name: /set up 2fa/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /set up 2fa/i }));
    await waitFor(() => expect(screen.getByAltText("2FA QR code")).toBeInTheDocument());

    const inputs = Array.from(document.querySelectorAll('input[inputmode="numeric"]')) as HTMLInputElement[];
    ["1", "2", "3", "4", "5", "6"].forEach((d, i) => {
      fireEvent.change(inputs[i], { target: { value: d } });
    });

    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    });

    // QR still showing
    expect(screen.getByAltText("2FA QR code")).toBeInTheDocument();
  });

  it("pasting a 6-digit code triggers verification", async () => {
    await renderAndOpenQR();

    const inputs = Array.from(document.querySelectorAll('input[inputmode="numeric"]')) as HTMLInputElement[];
    fireEvent.paste(inputs[0], {
      clipboardData: { getData: () => "654321" },
    });

    await waitFor(() => {
      expect(screen.getByText(/2FA is set up and cannot be changed/i)).toBeInTheDocument();
    });
  });

  it("disables the OTP inputs while verifying is in-flight", async () => {
    // Hang the verify endpoint
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url === "/api/profile") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: { id: "u1", firstName: "J", lastName: "D", email: "j@e.com", role: "clientAdmin", twoFactorEnabled: false, twoFactorConfigured: false } }) } as Response);
      }
      if (url === "/api/auth/2fa/setup") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: { qrDataUrl: "data:image/png;base64,STUB", secret: "SEC" } }) } as Response);
      }
      if (url === "/api/auth/2fa/verify-setup") {
        return new Promise<Response>(() => { /* never resolves */ });
      }
      return Promise.reject(new Error(`Unexpected: ${url}`));
    }));

    render(<ProfilePage />);
    await waitFor(() => expect(screen.getByRole("button", { name: /set up 2fa/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /set up 2fa/i }));
    await waitFor(() => expect(screen.getByAltText("2FA QR code")).toBeInTheDocument());

    const inputs = Array.from(document.querySelectorAll('input[inputmode="numeric"]')) as HTMLInputElement[];
    await act(async () => {
      ["1", "2", "3", "4", "5", "6"].forEach((d, i) => {
        fireEvent.change(inputs[i], { target: { value: d } });
      });
    });

    // While verifying, OTP inputs should be disabled
    const frozenInputs = Array.from(document.querySelectorAll('input[inputmode="numeric"]')) as HTMLInputElement[];
    frozenInputs.forEach((inp) => expect(inp).toBeDisabled());
  });
});
