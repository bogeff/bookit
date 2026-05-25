import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

// ─── Context mocks ─────────────────────────────────────────────────────────────

const mockClose = vi.fn();

vi.mock("@/contexts/RegisterModalContext", () => ({
  useRegisterModal: () => ({ isOpen: true, close: mockClose, selectedPlan: null }),
}));

vi.mock("@/contexts/LoginModalContext", () => ({
  useLoginModal: () => ({ open: vi.fn() }),
}));

const mockT: Record<string, string> = {
  // registration form labels
  firstName: "First name",
  lastName: "Last name",
  email: "Email",
  phone: "Phone",
  password: "Password",
  passwordHint: "Min. 8 characters",
  businessName: "Business name",
  address: "Address",
  city: "City",
  ebms: "EBMS",
  edbs: "EDBS",
  businessEmail: "Business email",
  logoLabel: "Logo",
  optional: "optional",
  // misc
  register: "Register",
  cancel: "Cancel",
  signIn: "Sign in",
  alreadyHaveAccount: "Already have an account?",
  registrationSuccess: "Registration submitted!",
  registrationPending: "We will review your application.",
  backToHome: "Back to home",
  selectCity: "Select city",
  somethingWentWrong: "Something went wrong",
  planLabel: "Plan",
  // plan keys
  starterPlan: "Starter",
  growthPlan: "Growth",
  proPlan: "Pro",
};

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", setLang: vi.fn(), t: mockT }),
}));

// Stub fetch — registration form doesn't submit in these tests
vi.stubGlobal("fetch", vi.fn());

import { RegisterModal } from "./RegisterModal";

beforeEach(() => {
  mockClose.mockClear();
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn());
});

// ─── Issue 17 — password visibility toggle ─────────────────────────────────────

describe("RegisterModal — password visibility toggle", () => {
  it("password field is type=password by default", () => {
    render(<RegisterModal />);
    const pwInput = screen.getByPlaceholderText("••••••••");
    expect(pwInput).toHaveAttribute("type", "password");
  });

  it("eye icon button is labelled 'Show password' initially", () => {
    render(<RegisterModal />);
    expect(screen.getByLabelText("Show password")).toBeInTheDocument();
  });

  it("clicking the eye icon reveals the password (type changes to text)", () => {
    render(<RegisterModal />);
    fireEvent.click(screen.getByLabelText("Show password"));
    expect(screen.getByPlaceholderText("••••••••")).toHaveAttribute("type", "text");
  });

  it("button label switches to 'Hide password' after reveal", () => {
    render(<RegisterModal />);
    fireEvent.click(screen.getByLabelText("Show password"));
    expect(screen.getByLabelText("Hide password")).toBeInTheDocument();
  });

  it("clicking the eye icon a second time hides the password again", () => {
    render(<RegisterModal />);
    fireEvent.click(screen.getByLabelText("Show password"));
    fireEvent.click(screen.getByLabelText("Hide password"));
    expect(screen.getByPlaceholderText("••••••••")).toHaveAttribute("type", "password");
  });

  it("password typed before reveal is preserved after toggle", () => {
    render(<RegisterModal />);
    const pwInput = screen.getByPlaceholderText("••••••••") as HTMLInputElement;
    fireEvent.change(pwInput, { target: { value: "MySecret99!" } });
    fireEvent.click(screen.getByLabelText("Show password"));
    expect(pwInput.value).toBe("MySecret99!");
    expect(pwInput).toHaveAttribute("type", "text");
  });

  it("toggling reveal multiple times cycles correctly", () => {
    render(<RegisterModal />);
    const pwInput = screen.getByPlaceholderText("••••••••");
    // show
    fireEvent.click(screen.getByLabelText("Show password"));
    expect(pwInput).toHaveAttribute("type", "text");
    // hide
    fireEvent.click(screen.getByLabelText("Hide password"));
    expect(pwInput).toHaveAttribute("type", "password");
    // show again
    fireEvent.click(screen.getByLabelText("Show password"));
    expect(pwInput).toHaveAttribute("type", "text");
  });

  it("eye icon is independent of other fields — other field values are unaffected", () => {
    render(<RegisterModal />);
    // Fill the password field, then toggle visibility and verify it doesn't disturb the form
    const pwInput = screen.getByPlaceholderText("••••••••") as HTMLInputElement;
    fireEvent.change(pwInput, { target: { value: "TestPass1!" } });
    expect(() => {
      fireEvent.click(screen.getByLabelText("Show password"));
      fireEvent.click(screen.getByLabelText("Hide password"));
    }).not.toThrow();
    // Password value should be unchanged after toggling
    expect(pwInput.value).toBe("TestPass1!");
  });
});
