import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const mockT: Record<string, string> = {
  somethingWentWrong: "Something went wrong",
  browseOtherBusinesses: "Browse other businesses on Calendra",
  cancelBookingTitle: "Cancel your appointment",
  cancelBookingDesc: "Are you sure you want to cancel this appointment?",
  confirmCancelBooking: "Yes, cancel it",
  keepBooking: "No, keep it",
  bookingCancelledTitle: "Appointment cancelled",
  bookingCancelledFree: "Your appointment was cancelled at no charge.",
  bookingCancelledWithPenalty: "Your appointment was cancelled. A fee of {amount} MKD applies.",
  cancelFailedTitle: "We could not cancel that",
};

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", setLang: vi.fn(), t: mockT }),
}));

import { CancelBooking } from "./CancelBooking";

const fetchMock = vi.fn();

function jsonResponse(ok: boolean, body: unknown, status = ok ? 200 : 400) {
  return { ok, status, json: async () => body } as Response;
}

const confirmButton = () => screen.getByRole("button", { name: "Yes, cancel it" });

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockResolvedValue(jsonResponse(true, { success: true, data: { penaltyAmount: 0 } }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CancelBooking", () => {
  it("asks for confirmation before cancelling anything", () => {
    render(<CancelBooking token="tok-abc" />);

    expect(screen.getByText("Cancel your appointment")).toBeInTheDocument();
    expect(confirmButton()).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("DELETEs the booking by its token", async () => {
    render(<CancelBooking token="tok-abc" />);
    fireEvent.click(confirmButton());

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/api/v1/public/bookings/tok-abc");
    expect(init.method).toBe("DELETE");
  });

  it("url-encodes a token with awkward characters", async () => {
    render(<CancelBooking token="a/b c" />);
    fireEvent.click(confirmButton());

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][0]).toContain("a%2Fb%20c");
  });

  it("confirms a free cancellation", async () => {
    render(<CancelBooking token="tok-abc" />);
    fireEvent.click(confirmButton());

    expect(await screen.findByText("Appointment cancelled")).toBeInTheDocument();
    expect(screen.getByText("Your appointment was cancelled at no charge.")).toBeInTheDocument();
  });

  // The penalty comes from the API, never from a calculation here. → ADR-0003
  it("reports the penalty the API returned", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(true, { success: true, data: { penaltyAmount: 500 } }),
    );
    render(<CancelBooking token="tok-abc" />);
    fireEvent.click(confirmButton());

    expect(await screen.findByText(/A fee of 500 MKD applies/)).toBeInTheDocument();
  });

  it("shows the API's reason when the cancel is refused", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(false, {
        success: false,
        error: { code: "CANCEL_FAILED", message: "Already cancelled" },
      }),
    );
    render(<CancelBooking token="tok-abc" />);
    fireEvent.click(confirmButton());

    expect(await screen.findByText("We could not cancel that")).toBeInTheDocument();
    expect(screen.getByText("Already cancelled")).toBeInTheDocument();
  });

  it("reports a network failure", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    render(<CancelBooking token="tok-abc" />);
    fireEvent.click(confirmButton());

    expect(await screen.findByText("We could not cancel that")).toBeInTheDocument();
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
  });

  it("disables the button while the request is in flight", async () => {
    let release: (v: Response) => void = () => {};
    fetchMock.mockReturnValue(new Promise<Response>((r) => { release = r; }));
    render(<CancelBooking token="tok-abc" />);

    fireEvent.click(confirmButton());
    await waitFor(() => expect(confirmButton()).toBeDisabled());

    release(jsonResponse(true, { success: true, data: { penaltyAmount: 0 } }));
    expect(await screen.findByText("Appointment cancelled")).toBeInTheDocument();
  });
});
