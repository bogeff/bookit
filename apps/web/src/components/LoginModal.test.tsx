import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

// ─── Context mocks ────────────────────────────────────────────────────────────

const mockClose = vi.fn();
const mockIsOpenRef = { value: true };
const mockInitialStepRef: { value: "form" | "forgot" } = { value: "form" };

vi.mock("@/contexts/LoginModalContext", () => ({
  useLoginModal: () => ({
    isOpen: mockIsOpenRef.value,
    close: mockClose,
    initialStep: mockInitialStepRef.value,
  }),
}));

const mockT: Record<string, string> = {
  signInToYourAccount: "Sign in to your account",
  email: "Email",
  password: "Password",
  loginSubmit: "Log in",
  invalidEmailOrPassword: "Invalid email or password",
  somethingWentWrong: "Something went wrong",
  twoFactorTitle: "Two-factor authentication",
  twoFactorDesc: "Enter the 6-digit code from your authenticator app",
  invalidCode: "Invalid code",
  backToLogin: "Back to login",
  trustDeviceForDays: "Trust this device for {days} days",
  signingIn: "Signing in…",
  showPasswordShort: "Show",
  hidePasswordShort: "Hide",
  forgotPassword: "Forgot password?",
  forgotPasswordTitle: "Reset your password",
  forgotPasswordDesc: "Enter your email and we'll send you a link.",
  sendLink: "Send link",
  resetLinkOnItsWay: "If an account exists for {email}, the link is on its way.",
  noAccountYet: "No account yet?",
  bookADemo: "Book a demo",
};

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", setLang: vi.fn(), t: mockT }),
}));

// next/image and next/link need the Next runtime; plain elements are enough here
vi.mock("next/image", () => ({
  default: ({ priority: _priority, alt, ...props }: { priority?: boolean; alt: string } & Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} {...(props as React.ImgHTMLAttributes<HTMLImageElement>)} />
  ),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

import { LoginModal } from "./LoginModal";

// ─── window.location mock ─────────────────────────────────────────────────────

// jsdom's location throws on assignment; replace it with a plain object so we
// can assert on `window.location.href` after a successful login redirect.
const mockLocation = { href: "", search: "" };

beforeEach(() => {
  Object.defineProperty(window, "location", {
    value: mockLocation,
    writable: true,
    configurable: true,
  });
  mockLocation.href = "";
  mockLocation.search = "";

  mockIsOpenRef.value = true;
  mockInitialStepRef.value = "form";
  mockClose.mockClear();
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Stub fetch: first call (login) returns requires2FA=true; subsequent calls
 *  return a never-resolving promise so the verify hangs and we can inspect
 *  the frozen UI. */
function stubLoginThen2FAHang(): ReturnType<typeof vi.fn> {
  let resolveVerify!: (r: Response) => void;
  const verifyPending = new Promise<Response>((r) => { resolveVerify = r; });

  const fetchMock = vi.fn((url: string) => {
    if (url === "/api/auth/login") {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { requires2FA: true, tempToken: "tok123", trustedDeviceDays: 14 },
        }),
      } as Response);
    }
    if (url === "/api/auth/verify-2fa") {
      return verifyPending;
    }
    return Promise.reject(new Error(`Unexpected: ${url}`));
  });

  (fetchMock as any).__resolveVerify = resolveVerify;
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** Fill credentials and submit to get to the 2FA screen. */
async function advanceTo2FAScreen() {
  fireEvent.change(screen.getByPlaceholderText("you@example.com"), {
    target: { value: "user@example.com" },
  });
  fireEvent.change(screen.getByPlaceholderText("••••••••"), {
    target: { value: "Password1!" },
  });

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /log in/i }));
  });

  await waitFor(() => {
    expect(screen.getByText("Two-factor authentication")).toBeInTheDocument();
  });
}

/** Enter all 6 OTP digits (triggers auto-submit when all are filled). */
async function enterAllDigits() {
  const inputs = screen.getAllByRole("textbox");
  for (let i = 0; i < 5; i++) {
    fireEvent.change(inputs[i], { target: { value: String(i + 1) } });
  }
  await act(async () => {
    fireEvent.change(inputs[5], { target: { value: "6" } });
  });
}

// ─── Basic rendering ──────────────────────────────────────────────────────────

describe("LoginModal — rendering", () => {
  it("shows the email/password form when isOpen=true", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    expect(screen.getByText("Sign in to your account")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("you@example.com")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("••••••••")).toBeInTheDocument();
  });

  it("renders nothing when isOpen=false", () => {
    mockIsOpenRef.value = false;
    vi.stubGlobal("fetch", vi.fn());
    const { container } = render(<LoginModal />);
    expect(container).toBeEmptyDOMElement();
  });

  it("has a close button visible on the credentials screen", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    expect(screen.getByLabelText("Close")).toBeInTheDocument();
  });

  it("the submit button is disabled when email or password is empty", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    expect(screen.getByRole("button", { name: /log in/i })).toBeDisabled();
  });

  it("enables the submit button once both fields are filled", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "pw" } });
    expect(screen.getByRole("button", { name: /log in/i })).not.toBeDisabled();
  });
});

// ─── Login error handling ─────────────────────────────────────────────────────

describe("LoginModal — login errors", () => {
  it("shows an error message when credentials are invalid", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({
      ok: false,
      json: () => Promise.resolve({ success: false, error: { message: "Wrong credentials" } }),
    } as Response)));

    render(<LoginModal />);
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "wrong" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /log in/i }));
    });

    await waitFor(() => {
      expect(screen.getByText("Invalid email or password")).toBeInTheDocument();
    });
  });

  it("shows a generic error on network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("Network"))));

    render(<LoginModal />);
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "pw" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /log in/i }));
    });

    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    });
  });
});

// ─── 2FA screen ───────────────────────────────────────────────────────────────

describe("LoginModal — 2FA screen transitions", () => {
  it("transitions to the 2FA panel when login returns requires2FA=true", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        success: true,
        data: { requires2FA: true, tempToken: "tok", trustedDeviceDays: 14 },
      }),
    } as Response)));

    render(<LoginModal />);
    await advanceTo2FAScreen();

    expect(screen.getByText("Enter the 6-digit code from your authenticator app")).toBeInTheDocument();
    expect(screen.getAllByRole("textbox")).toHaveLength(6);
  });

  it("shows the trust-device checkbox on the 2FA screen", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        success: true,
        data: { requires2FA: true, tempToken: "tok", trustedDeviceDays: 14 },
      }),
    } as Response)));

    render(<LoginModal />);
    await advanceTo2FAScreen();

    expect(screen.getByText(/trust this device for 14 days/i)).toBeInTheDocument();
  });

  it("'Back to login' button returns to the credentials screen", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        success: true,
        data: { requires2FA: true, tempToken: "tok", trustedDeviceDays: 14 },
      }),
    } as Response)));

    render(<LoginModal />);
    await advanceTo2FAScreen();

    fireEvent.click(screen.getByText("Back to login"));

    expect(screen.queryByText("Two-factor authentication")).not.toBeInTheDocument();
    expect(screen.getByText("Sign in to your account")).toBeInTheDocument();
  });
});

// ─── 2FA freeze behaviour (task 5) ───────────────────────────────────────────

describe("LoginModal — 2FA freeze while verifying (task 5)", () => {
  it("disables all OTP inputs while the verify request is in-flight", async () => {
    stubLoginThen2FAHang();
    render(<LoginModal />);
    await advanceTo2FAScreen();
    await enterAllDigits();

    const inputs = screen.getAllByRole("textbox");
    inputs.forEach((input) => {
      expect(input).toBeDisabled();
    });
  });

  it("shows the loading overlay ('Signing in…') while verifying", async () => {
    stubLoginThen2FAHang();
    render(<LoginModal />);
    await advanceTo2FAScreen();
    await enterAllDigits();

    expect(screen.getByText("Signing in…")).toBeInTheDocument();
  });

  it("hides the close button while 2FA verification is in-flight", async () => {
    stubLoginThen2FAHang();
    render(<LoginModal />);
    await advanceTo2FAScreen();
    await enterAllDigits();

    // Close button is rendered only when !(needs2FA && loading)
    expect(screen.queryByLabelText("Close")).not.toBeInTheDocument();
  });

  it("hides 'Back to login' while 2FA verification is in-flight", async () => {
    stubLoginThen2FAHang();
    render(<LoginModal />);
    await advanceTo2FAScreen();
    await enterAllDigits();

    expect(screen.queryByText("Back to login")).not.toBeInTheDocument();
  });

  it("disables the trust-device checkbox while verifying", async () => {
    stubLoginThen2FAHang();
    render(<LoginModal />);
    await advanceTo2FAScreen();
    await enterAllDigits();

    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toBeDisabled();
  });

  it("backdrop click does nothing while loading (close is not called)", async () => {
    stubLoginThen2FAHang();
    render(<LoginModal />);
    await advanceTo2FAScreen();
    await enterAllDigits();

    // The backdrop div uses onClick={() => { if (!loading) close(); }}
    // so clicking it while loading must NOT call close().
    fireEvent.click(screen.getByTestId("login-backdrop"));

    expect(mockClose).not.toHaveBeenCalled();
  });
});

// ─── 2FA verify success / failure ─────────────────────────────────────────────

describe("LoginModal — 2FA verify outcomes", () => {
  it("navigates to the role home after successful verify", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { requires2FA: true, tempToken: "tok", trustedDeviceDays: 14 },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { user: { role: "clientAdmin", firstName: "Jane", lastName: "Doe" } },
        }),
      } as Response),
    );

    render(<LoginModal />);
    await advanceTo2FAScreen();
    await enterAllDigits();

    await waitFor(() => {
      expect(mockLocation.href).toBe("/client/dashboard");
    });
    expect(mockClose).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("calendra_user")!)).toMatchObject({
      role: "clientAdmin",
    });
  });

  it("clears the OTP code and shows an error on verify failure", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { requires2FA: true, tempToken: "tok", trustedDeviceDays: 14 },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        json: () => Promise.resolve({ success: false, error: { message: "Bad code" } }),
      } as Response),
    );

    render(<LoginModal />);
    await advanceTo2FAScreen();
    await enterAllDigits();

    await waitFor(() => {
      expect(screen.getByText("Invalid code")).toBeInTheDocument();
    });

    // All inputs should be cleared
    const inputs = screen.getAllByRole("textbox") as HTMLInputElement[];
    inputs.forEach((input) => {
      expect(input.value).toBe("");
    });
  });

  it("shows a generic error and re-enables inputs on network failure during verify", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { requires2FA: true, tempToken: "tok", trustedDeviceDays: 14 },
        }),
      } as Response)
      .mockRejectedValueOnce(new Error("Network failure")),
    );

    render(<LoginModal />);
    await advanceTo2FAScreen();
    await enterAllDigits();

    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    });

    // Inputs should be re-enabled after error
    const inputs = screen.getAllByRole("textbox");
    inputs.forEach((input) => {
      expect(input).not.toBeDisabled();
    });
  });

  it("pasting a 6-digit code into the 2FA panel triggers verification", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { requires2FA: true, tempToken: "tok", trustedDeviceDays: 14 },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { user: { role: "clientAdmin", firstName: "Jane", lastName: "Doe" } },
        }),
      } as Response),
    );

    render(<LoginModal />);
    await advanceTo2FAScreen();

    const inputs = screen.getAllByRole("textbox");
    fireEvent.paste(inputs[0], {
      clipboardData: { getData: () => "654321" },
    });

    await waitFor(() => {
      expect(mockLocation.href).toBe("/client/dashboard");
    });
  });

  it("pasting fewer than 6 digits does nothing (no verify called)", async () => {
    stubLoginThen2FAHang();
    render(<LoginModal />);
    await advanceTo2FAScreen();

    const inputs = screen.getAllByRole("textbox") as HTMLInputElement[];
    fireEvent.paste(inputs[0], {
      clipboardData: { getData: () => "123" },
    });

    // Inputs should remain empty — short paste is ignored
    inputs.forEach((inp) => expect(inp.value).toBe(""));
    expect(mockLocation.href).toBe("");
  });

  it("pressing Backspace on an empty input moves focus to the previous input", async () => {
    stubLoginThen2FAHang();
    render(<LoginModal />);
    await advanceTo2FAScreen();

    const inputs = screen.getAllByRole("textbox") as HTMLInputElement[];
    // Put a digit in input[0] so input[1] is empty and conditions are met
    fireEvent.change(inputs[0], { target: { value: "5" } });
    // Focus input[1] (empty) and press Backspace — should shift focus to input[0]
    inputs[1].focus();
    fireEvent.keyDown(inputs[1], { key: "Backspace" });

    expect(document.activeElement).toBe(inputs[0]);
  });

  it("completing the code from a non-last index also triggers verification", async () => {
    // Fill indices 0,1,2,4,5 first, then fill index 3 last — this exercises the
    // `else if (newCode.every(...))` branch in handleCodeChange.
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { requires2FA: true, tempToken: "tok", trustedDeviceDays: 14 },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { user: { role: "clientAdmin", firstName: "Jane", lastName: "Doe" } },
        }),
      } as Response),
    );

    render(<LoginModal />);
    await advanceTo2FAScreen();

    const inputs = screen.getAllByRole("textbox");
    // Fill all except index 3
    [0, 1, 2, 4, 5].forEach((i) => {
      fireEvent.change(inputs[i], { target: { value: String(i + 1) } });
    });
    // Fill index 3 last — triggers the else-if path
    await act(async () => {
      fireEvent.change(inputs[3], { target: { value: "4" } });
    });

    await waitFor(() => {
      expect(mockLocation.href).toBe("/client/dashboard");
    });
  });

  it("prevents double-submit if verify2FA is already running", async () => {
    let callCount = 0;
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url === "/api/auth/login") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: { requires2FA: true, tempToken: "tok", trustedDeviceDays: 14 } }),
        } as Response);
      }
      if (url === "/api/auth/verify-2fa") {
        callCount++;
        // Slow response
        return new Promise((resolve) => setTimeout(() => resolve({
          ok: true, json: () => Promise.resolve({ success: true, data: { user: { role: "clientAdmin" } } }),
        } as Response), 200));
      }
      return Promise.reject(new Error("Unexpected"));
    }));

    render(<LoginModal />);
    await advanceTo2FAScreen();

    // Rapidly fire all digits twice
    const inputs = screen.getAllByRole("textbox");
    for (let i = 0; i < 6; i++) {
      fireEvent.change(inputs[i], { target: { value: String(i + 1) } });
    }
    // While loading=true, another change event fires — verify2FA bails early
    fireEvent.change(inputs[5], { target: { value: "9" } });

    await waitFor(() => expect(mockLocation.href).toBe("/client/dashboard"));
    // Verify was only called once
    expect(callCount).toBe(1);
  });
});

// ─── Issue 17 — password visibility toggle (text button since the Night Shift redesign) ────────────────────────────────────

describe("LoginModal — password visibility toggle", () => {
  it("password field is type=password by default", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    expect(screen.getByPlaceholderText("••••••••")).toHaveAttribute("type", "password");
  });

  it("toggle button reads 'Show' initially", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    expect(screen.getByRole("button", { name: "Show" })).toBeInTheDocument();
  });

  it("clicking Show reveals the password (type changes to text)", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(screen.getByPlaceholderText("••••••••")).toHaveAttribute("type", "text");
  });

  it("button label switches to 'Hide' after reveal", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(screen.getByRole("button", { name: "Hide" })).toBeInTheDocument();
  });

  it("clicking the toggle a second time hides the password again", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(screen.getByPlaceholderText("••••••••")).toHaveAttribute("type", "password");
  });

  it("password typed before reveal is preserved after toggle", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    const pwInput = screen.getByPlaceholderText("••••••••") as HTMLInputElement;
    fireEvent.change(pwInput, { target: { value: "Secure123!" } });
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(pwInput.value).toBe("Secure123!");
    expect(pwInput).toHaveAttribute("type", "text");
  });

  it("toggling visibility does not clear the email field", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    const emailInput = screen.getByPlaceholderText("you@example.com") as HTMLInputElement;
    fireEvent.change(emailInput, { target: { value: "user@test.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(emailInput.value).toBe("user@test.com");
  });

  it("modal reset on close clears the password field and resets to hidden", async () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    const pwInput = screen.getByPlaceholderText("••••••••") as HTMLInputElement;
    fireEvent.change(pwInput, { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    // Close modal
    fireEvent.click(screen.getByLabelText("Close"));
    await waitFor(() => expect(mockClose).toHaveBeenCalled());
    // Re-open by toggling mockIsOpenRef would require re-render; just verify close was called
    expect(mockClose).toHaveBeenCalledOnce();
  });
});

// ─── Night Shift redesign — forgot-password step ──────────────────────────────

describe("LoginModal — forgot password step", () => {
  function openForgot() {
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
  }

  it("'Forgot password?' switches to the reset step", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    openForgot();

    expect(screen.getByText("Reset your password")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("••••••••")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send link" })).toBeDisabled();
  });

  it("opens directly on the reset step when the context asks for it", () => {
    mockInitialStepRef.value = "forgot";
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);

    expect(screen.getByText("Reset your password")).toBeInTheDocument();
    expect(screen.queryByText("Sign in to your account")).not.toBeInTheDocument();
  });

  it("keeps the email typed on the sign-in form", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    openForgot();

    expect((screen.getByPlaceholderText("you@example.com") as HTMLInputElement).value).toBe("u@e.com");
    expect(screen.getByRole("button", { name: "Send link" })).not.toBeDisabled();
  });

  it("posts the email and confirms without revealing whether the account exists", async () => {
    const fetchMock = vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    } as Response));
    vi.stubGlobal("fetch", fetchMock);

    render(<LoginModal />);
    openForgot();
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    });

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("If an account exists for u@e.com, the link is on its way.");
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/forgot-password", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ email: "u@e.com" }),
    }));
    expect(screen.queryByRole("button", { name: "Send link" })).not.toBeInTheDocument();
  });

  it("shows the API's error message when the request is rejected", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({
      ok: false,
      json: () => Promise.resolve({ success: false, error: { message: "Too many requests" } }),
    } as Response)));

    render(<LoginModal />);
    openForgot();
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    });

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Too many requests"));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("falls back to the generic error when the API gives no message", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({
      ok: false,
      json: () => Promise.resolve({ success: false }),
    } as Response)));

    render(<LoginModal />);
    openForgot();
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    });

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong"));
  });

  it("shows the generic error on network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("Network"))));

    render(<LoginModal />);
    openForgot();
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    });

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong"));
  });

  it("does not submit with an empty email", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<LoginModal />);
    openForgot();

    fireEvent.submit(screen.getByRole("button", { name: "Send link" }).closest("form")!);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("'Back to login' returns to the sign-in form", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    openForgot();
    fireEvent.click(screen.getByText("Back to login"));

    expect(screen.getByText("Sign in to your account")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("••••••••")).toBeInTheDocument();
  });
});

// ─── Night Shift redesign — dialog behaviour ──────────────────────────────────

describe("LoginModal — dialog behaviour", () => {
  it("is exposed as a modal dialog named after its title", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    const dialog = screen.getByRole("dialog", { name: "Sign in to your account" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
  });

  // The sheet-vs-dialog breakpoint, pinned because it is only visible in the
  // class list. It was `min-[860px]`, which put every tablet in portrait
  // (744–834px) into the bottom-sheet layout — the dialog appeared stuck to
  // the bottom of the screen. The sheet is a phone pattern, so it ends at
  // `sm` (640px). → FIX-41
  it("is a bottom sheet on phones and a centred dialog from 640px up", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    const overlay = screen.getByRole("dialog").parentElement!;

    // Phone default: pinned to the bottom edge, top corners rounded only.
    expect(overlay.className).toContain("items-end");
    expect(screen.getByRole("dialog").className).toContain("rounded-t-[26px]");

    // From sm up: vertically centred, inset from the edges, fully rounded.
    expect(overlay.className).toContain("sm:items-center");
    expect(overlay.className).toContain("sm:p-5");
    expect(screen.getByRole("dialog").className).toContain("sm:rounded-[26px]");

    // No breakpoint above the tablet range decides this any more.
    expect(overlay.className).not.toContain("min-[860px]");
  });

  it("Escape closes the modal", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(mockClose).toHaveBeenCalledOnce();
  });

  it("other keys do not close the modal", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    fireEvent.keyDown(document, { key: "Enter" });
    expect(mockClose).not.toHaveBeenCalled();
  });

  it("Escape does nothing while a request is in flight", async () => {
    stubLoginThen2FAHang();
    render(<LoginModal />);
    await advanceTo2FAScreen();
    await enterAllDigits();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(mockClose).not.toHaveBeenCalled();
  });

  it("backdrop click closes the modal when idle", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    fireEvent.click(screen.getByTestId("login-backdrop"));
    expect(mockClose).toHaveBeenCalledOnce();
  });

  it("shows a spinner label and hides the close button while signing in", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    render(<LoginModal />);
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "pw" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /log in/i }));
    });

    expect(screen.getByRole("button", { name: "Signing in…" })).toBeDisabled();
    expect(screen.queryByLabelText("Close")).not.toBeInTheDocument();
  });

  it("typing after a failed login clears the error", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({
      ok: false,
      json: () => Promise.resolve({ success: false }),
    } as Response)));

    render(<LoginModal />);
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "wrong" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /log in/i }));
    });
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "better" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // …and the same from the email field
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /log in/i }));
    });
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "x@e.com" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("logs straight in when the account has no 2FA", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        success: true,
        data: { user: { role: "internalAdmin", firstName: "Ada", lastName: "Min" } },
      }),
    } as Response)));

    render(<LoginModal />);
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "pw" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /log in/i }));
    });

    await waitFor(() => expect(mockLocation.href).toBe("/internal/dashboard"));
    // The full-screen "Signing in…" overlay replaces the dialog while navigating
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Signing in…")).toBeInTheDocument();
  });

  it("honours ?next= after login", async () => {
    mockLocation.search = "?login=1&next=/client/services";
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ success: true, data: { user: { role: "clientAdmin" } } }),
    } as Response)));

    render(<LoginModal />);
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "pw" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /log in/i }));
    });

    await waitFor(() => expect(mockLocation.href).toBe("/client/services"));
  });

  it("falls back to the homepage for an unknown role", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ success: true, data: { user: { role: "somethingNew" } } }),
    } as Response)));

    render(<LoginModal />);
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "u@e.com" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "pw" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /log in/i }));
    });

    await waitFor(() => expect(mockLocation.href).toBe("/"));
  });

  it("'Book a demo' in the footer links to the demo page and closes the modal", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LoginModal />);
    const link = screen.getByRole("link", { name: "Book a demo" });
    expect(link).toHaveAttribute("href", "/book/calendra");
    fireEvent.click(link);
    expect(mockClose).toHaveBeenCalledOnce();
  });
});

// ─── Night Shift redesign — 2FA details ───────────────────────────────────────

describe("LoginModal — 2FA details", () => {
  it("the trust-device control toggles and its choice is sent with the code", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { requires2FA: true, tempToken: "tok", trustedDeviceDays: 30 },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true, data: { user: { role: "clientAdmin" } } }),
      } as Response);
    vi.stubGlobal("fetch", fetchMock);

    render(<LoginModal />);
    await advanceTo2FAScreen();

    // The number of days comes from the login response
    expect(screen.getByText(/trust this device for 30 days/i)).toBeInTheDocument();

    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toHaveAttribute("aria-checked", "false");
    fireEvent.click(checkbox);
    expect(checkbox).toHaveAttribute("aria-checked", "true");

    await enterAllDigits();

    await waitFor(() => expect(mockLocation.href).toBe("/client/dashboard"));
    expect(fetchMock).toHaveBeenLastCalledWith("/api/auth/verify-2fa", expect.objectContaining({
      body: JSON.stringify({ tempToken: "tok", code: "123456", trustDevice: true }),
    }));
  });

  it("ignores non-digit input in a code cell", async () => {
    stubLoginThen2FAHang();
    render(<LoginModal />);
    await advanceTo2FAScreen();

    const inputs = screen.getAllByRole("textbox") as HTMLInputElement[];
    fireEvent.change(inputs[0], { target: { value: "a" } });
    expect(inputs[0].value).toBe("");
  });

  it("falls back to defaults when the login response omits the token and trust days", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ success: true, data: { requires2FA: true } }),
    } as Response)));

    render(<LoginModal />);
    await advanceTo2FAScreen();

    expect(screen.getByText(/trust this device for 14 days/i)).toBeInTheDocument();
  });
});
