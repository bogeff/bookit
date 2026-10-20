import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

// ─── Routing mocks ────────────────────────────────────────────────────────────

const mockPush = vi.fn();
const searchParamsRef = { value: new URLSearchParams("token=valid-token") };

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => searchParamsRef.value,
}));

const mockT: Record<string, string> = {
  newPassword: "New Password",
  enterNewPassword: "Enter new password",
  confirmNewPassword: "Confirm new password",
  passwordsDoNotMatch: "Passwords do not match",
  passwordTooShort: "Password must be at least 8 characters",
  somethingWentWrong: "Something went wrong",
  setNewPasswordTitle: "Set a new password",
  setNewPasswordDesc: "Choose a new password for your Calendra account.",
  setNewPasswordAction: "Save password",
  passwordUpdatedTitle: "Password updated",
  passwordUpdatedDesc: "You can now sign in with your new password.",
  resetLinkInvalidTitle: "This link is no longer valid",
  resetLinkInvalidDesc: "The reset link has expired or has already been used.",
  requestNewResetLink: "Request a new link",
  goToLogin: "Go to sign in",
};

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", setLang: vi.fn(), t: mockT }),
}));

import { ResetPasswordForm } from "./ResetPasswordForm";

const fetchMock = vi.fn();

function jsonResponse(ok: boolean, body: unknown, status = ok ? 200 : 400) {
  return { ok, status, json: async () => body } as Response;
}

async function fillAndSubmit(password: string, confirm = password) {
  fireEvent.change(screen.getByLabelText("New Password"), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: confirm } });
  fireEvent.click(screen.getByRole("button", { name: "Save password" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  searchParamsRef.value = new URLSearchParams("token=valid-token");
  fetchMock.mockResolvedValue(jsonResponse(true, { success: true, data: {} }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ResetPasswordForm", () => {
  it("renders the form when a token is present", () => {
    render(<ResetPasswordForm />);
    expect(screen.getByText("Set a new password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save password" })).toBeInTheDocument();
  });

  it("posts the token and the new password", async () => {
    render(<ResetPasswordForm />);
    await fillAndSubmit("a-long-enough-password");

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/auth/reset-password");
    expect(JSON.parse(init.body)).toEqual({
      token: "valid-token",
      newPassword: "a-long-enough-password",
    });
  });

  it("shows the success state after a successful reset", async () => {
    render(<ResetPasswordForm />);
    await fillAndSubmit("a-long-enough-password");

    expect(await screen.findByText("Password updated")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save password" })).not.toBeInTheDocument();
  });

  // Validation runs before the request so a mistyped confirmation never
  // burns the single-use token.
  it("rejects a mismatched confirmation without calling the API", async () => {
    render(<ResetPasswordForm />);
    await fillAndSubmit("a-long-enough-password", "something-else");

    expect(await screen.findByRole("alert")).toHaveTextContent("Passwords do not match");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a short password without calling the API", async () => {
    render(<ResetPasswordForm />);
    await fillAndSubmit("short");

    expect(await screen.findByRole("alert")).toHaveTextContent("at least 8 characters");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the dead-link state when there is no token in the URL", () => {
    searchParamsRef.value = new URLSearchParams("");
    render(<ResetPasswordForm />);

    expect(screen.getByText("This link is no longer valid")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save password" })).not.toBeInTheDocument();
  });

  // An expired or used link needs a new email, not another attempt — so it
  // replaces the form instead of showing an inline error over it.
  it.each([
    ["RESET_TOKEN_EXPIRED"],
    ["RESET_TOKEN_USED"],
    ["RESET_TOKEN_INVALID"],
  ])("replaces the form with the dead-link state on %s", async (code) => {
    fetchMock.mockResolvedValue(
      jsonResponse(false, { success: false, error: { code, message: "nope" } }),
    );
    render(<ResetPasswordForm />);
    await fillAndSubmit("a-long-enough-password");

    expect(await screen.findByText("This link is no longer valid")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save password" })).not.toBeInTheDocument();
  });

  it("keeps the form and shows the message for any other API error", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(false, { success: false, error: { code: "RATE_LIMITED", message: "Slow down" } }),
    );
    render(<ResetPasswordForm />);
    await fillAndSubmit("a-long-enough-password");

    expect(await screen.findByRole("alert")).toHaveTextContent("Slow down");
    expect(screen.getByRole("button", { name: "Save password" })).toBeInTheDocument();
  });

  it("reports a network failure without losing the form", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    render(<ResetPasswordForm />);
    await fillAndSubmit("a-long-enough-password");

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("button", { name: "Save password" })).toBeInTheDocument();
  });

  it("sends the user to request a new link from the dead-link state", () => {
    searchParamsRef.value = new URLSearchParams("");
    render(<ResetPasswordForm />);

    fireEvent.click(screen.getByRole("button", { name: "Request a new link" }));
    expect(mockPush).toHaveBeenCalledWith("/?forgot=1");
  });
});
