import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

// The three locales are the product, so every message this component shows must
// come from the dictionary and never from the API's English error text.
const mockT: Record<string, string> = {
  yourNameLabel: "Your name",
  phoneLabel: "Phone",
  sendVerificationCode: "Send verification code",
  continueToPayment: "Continue to payment",
  enterCodeSentTo: "Enter the code sent to",
  verificationCodeLabel: "Verification code",
  verifyAndBook: "Verify and book",
  invalidOtpCode: "That code is not right",
  otpMaxAttempts: "Too many attempts",
  otpTryAgainIn: "Try again in",
  otpSeconds: "seconds",
  somethingWentWrong: "Something went wrong",
  bookingFailed: "We could not book that",
  resendCode: "Resend code",
};

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", setLang: vi.fn(), t: mockT }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
}));

import { ConfirmBooking } from "./ConfirmBooking";

const PROPS = {
  businessSlug: "salon-ana",
  serviceId: "svc-1",
  staffId: "staff-1",
  startTime: "2026-12-10T09:00:00.000Z",
};

const json = (ok: boolean, body: unknown, status = ok ? 200 : 400) =>
  ({ ok, status, json: async () => body }) as Response;

/**
 * Routes by URL rather than by call order, because the component makes one
 * fetch on mount before the flow starts and an order-keyed mock would make
 * every assertion below depend on that.
 */
type Routes = {
  verify?: () => Promise<Response>;
  book?: () => Promise<Response>;
};

let fetchMock: ReturnType<typeof vi.fn>;

function stubFetch(routes: Routes = {}) {
  fetchMock = vi.fn((url: string) => {
    // No deposit info: keeps the component on the OTP path rather than payment.
    if (url.includes("/public/businesses/")) return Promise.resolve(json(true, { success: false }));
    if (url.includes("/otp/send")) return Promise.resolve(json(true, { success: true }));
    if (url.includes("/otp/verify")) {
      return (
        routes.verify?.() ??
        Promise.resolve(json(true, { success: true, data: { bookingToken: "real-token" } }))
      );
    }
    if (url.includes("/public/bookings")) {
      return (
        routes.book?.() ??
        Promise.resolve(json(true, { success: true, data: { bookingToken: "cancel-tok" } }))
      );
    }
    throw new Error(`unexpected fetch: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
}

const bodyOf = (urlPart: string) => {
  const call = fetchMock.mock.calls.find(([u]) => String(u).includes(urlPart));
  return call ? JSON.parse((call[1] as RequestInit).body as string) : undefined;
};

const bookingCalls = () =>
  fetchMock.mock.calls.filter(([u]) => String(u).includes("/public/bookings"));

/** Fills the details step and advances to the six-box code input. */
async function reachOtpStep() {
  render(<ConfirmBooking {...PROPS} />);

  const nameField = await screen.findByLabelText("Your name");
  fireEvent.change(nameField, { target: { value: "Ana Petrovska" } });
  fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "070111222" } });
  fireEvent.click(screen.getByRole("button", { name: "Send verification code" }));

  await screen.findByRole("group", { name: "Verification code" });
}

/** Pastes a whole code, which fills every box and fires onComplete. */
function enterCode(code: string) {
  fireEvent.paste(screen.getByRole("group", { name: "Verification code" }), {
    clipboardData: { getData: () => code },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  stubFetch();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ── FIX-38 ───────────────────────────────────────────────────────────────────
// This step used to reject every code except the literal "000000" in the
// browser, before the API was called — so a real SMS code could never complete
// a booking — and then, when the server verify failed, book on a literal
// "mock-booking-token" anyway. Both are gone: the API is the only authority.
describe("ConfirmBooking — OTP verification", () => {
  it("sends the typed code to the API instead of judging it locally", async () => {
    await reachOtpStep();
    enterCode("123456");

    await waitFor(() => expect(bodyOf("/otp/verify")).toBeDefined());
    expect(bodyOf("/otp/verify")).toEqual({ phone: "070111222", code: "123456" });
  });

  it("books with the token the API issued, not a placeholder", async () => {
    await reachOtpStep();
    enterCode("123456");

    await waitFor(() => expect(bookingCalls()).toHaveLength(1));
    expect(bodyOf("/public/bookings")).toMatchObject({ bookingToken: "real-token" });
  });

  // The heart of the fix: a rejected code must stop the flow, not fall through
  // to a booking attempt carrying a made-up token.
  it("does not attempt a booking when the API rejects the code", async () => {
    stubFetch({
      verify: async () =>
        json(false, { success: false, error: { code: "INVALID_OTP", message: "Invalid or expired code" } }, 401),
    });
    await reachOtpStep();
    enterCode("123456");

    expect(await screen.findByText("That code is not right")).toBeInTheDocument();
    expect(bookingCalls()).toHaveLength(0);
  });

  it("shows the localised message on a rejected code, not the API's English one", async () => {
    stubFetch({
      verify: async () =>
        json(false, { success: false, error: { code: "INVALID_OTP", message: "Invalid or expired code" } }, 401),
    });
    await reachOtpStep();
    enterCode("123456");

    expect(await screen.findByText("That code is not right")).toBeInTheDocument();
    expect(screen.queryByText("Invalid or expired code")).not.toBeInTheDocument();
  });

  // "000000" was the hardcoded pass. It must now be an ordinary code: sent to
  // the API, and refused if the API refuses it.
  it("treats 000000 as an ordinary code with no special meaning", async () => {
    stubFetch({
      verify: async () => json(false, { success: false, error: { code: "INVALID_OTP" } }, 401),
    });
    await reachOtpStep();
    enterCode("000000");

    await waitFor(() => expect(bodyOf("/otp/verify")).toEqual({ phone: "070111222", code: "000000" }));
    expect(await screen.findByText("That code is not right")).toBeInTheDocument();
    expect(bookingCalls()).toHaveLength(0);
  });

  // A transport failure is not a wrong code: it must not consume one of the
  // customer's three attempts or start the cooldown.
  it("reports a transport failure separately from a wrong code", async () => {
    stubFetch({ verify: () => Promise.reject(new Error("offline")) });
    await reachOtpStep();
    enterCode("123456");

    expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
    expect(screen.queryByText("That code is not right")).not.toBeInTheDocument();
    expect(screen.queryByText("Try again in")).not.toBeInTheDocument();
    expect(bookingCalls()).toHaveLength(0);
  });

  it("surfaces a slot conflict rather than a generic failure", async () => {
    stubFetch({
      book: async () => json(false, { success: false, error: { code: "SLOT_CONFLICT" } }, 409),
    });
    await reachOtpStep();
    enterCode("123456");

    await waitFor(() => expect(bookingCalls()).toHaveLength(1));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });
});
