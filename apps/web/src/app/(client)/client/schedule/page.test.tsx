import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";

// ─── Module mocks ─────────────────────────────────────────────────────────────

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", t: MOCK_T }),
}));

vi.mock("@/components/Toast", () => ({
  default: ({ message }: { message: string }) => (
    <div data-testid="toast">{message}</div>
  ),
}));

vi.mock("@/components/DatePicker", () => ({
  default: ({ value, onChange, placeholder }: {
    value: string; onChange: (v: string) => void; placeholder?: string;
  }) => (
    <input
      data-testid="date-picker"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
    />
  ),
}));

const MOCK_T: Record<string, string> = {
  daySun: "Sun", dayMon: "Mon", dayTue: "Tue", dayWed: "Wed",
  dayThu: "Thu", dayFri: "Fri", daySat: "Sat",
  addAppointment: "Add appointment",
  cancelAppointment: "Cancel appointments",
  cancelSelectedConfirm: "Are you sure?",
  sendSmsNotification: "Send SMS notification",
  cancelMessageLabel: "Message",
  cancelMessagePlaceholder: "Type a message…",
  yesCancel: "Yes, cancel",
  loadingLabel: "Processing...",
  appointmentCancelled: "Appointments cancelled",
  saveFailed: "Save failed",
  customer: "Customer",
  services: "Services",
  staff: "Staff",
  notes: "Notes",
  phone: "Phone",
  selectDate: "Select date",
  selectTime: "Select time",
  chooseService: "Choose service",
  allEmployees: "All employees",
  save: "Save",
  cancel: "Cancel",
  cancelMessage: "",
  noStaffActive: "No staff active",
  closedOnDay: "Closed",
};

import SchedulePage from "./page";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Returns the start of the current Monday (so bookings fall in the current week). */
function thisMonday(): Date {
  const d = new Date();
  const day = d.getDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(10, 0, 0, 0);
  return d;
}

function makeBookingRecord(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const start = thisMonday();
  start.setHours(10, 0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    id: "b1",
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    customerName: "ConfirmedCustomer",
    customerPhone: "+38970111222",
    service: { id: "svc-1", name: "Haircut" },
    serviceId: "svc-1",
    serviceSnapshot: { name: "Haircut" },
    staffId: "staff-1",
    notes: "",
    status: "confirmed",
    createdAt: new Date().toISOString(),
    bookingToken: "abc123def456",
    recurringGroupId: null,
    cancellationInitiator: null,
    ...overrides,
  };
}

function stubScheduleFetch(bookings: Record<string, unknown>[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url === "/api/client/staff") {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: [
                {
                  id: "staff-1",
                  firstName: "Ana",
                  lastName: "Anova",
                  isActive: true,
                  photoUrl: null,
                },
              ],
            }),
        } as Response);
      }
      if ((url as string).includes("/api/client/appointments")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: bookings }),
        } as Response);
      }
      if (url === "/api/client/services") {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: [{ id: "svc-1", name: "Haircut" }],
            }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: [] }),
      } as Response);
    }),
  );
}

async function renderSchedule(bookings: Record<string, unknown>[]) {
  stubScheduleFetch(bookings);
  await act(async () => {
    render(<SchedulePage />);
  });
  // Wait for loading to finish
  await waitFor(
    () => expect(screen.queryByText("Loading") ?? document.querySelector(".animate-pulse")).toBeNull(),
    { timeout: 3000 },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── Issue 20 — cancelled bookings filtered from calendar ─────────────────────

describe("Issue 20 — cancelled bookings filtered from the schedule calendar", () => {
  it("confirmed booking DOES appear on the calendar", async () => {
    await renderSchedule([makeBookingRecord()]);
    await waitFor(
      () => expect(screen.queryByText("ConfirmedCustomer")).toBeInTheDocument(),
      { timeout: 3000 },
    );
  });

  it("cancelled booking does NOT appear on the calendar", async () => {
    await renderSchedule([
      makeBookingRecord({ id: "cancelled-b1", customerName: "CancelledCustomer", status: "cancelled" }),
    ]);
    await waitFor(
      () => expect(screen.queryByText("CancelledCustomer")).toBeNull(),
      { timeout: 3000 },
    );
  });

  it("only confirmed bookings render when both confirmed and cancelled exist", async () => {
    await renderSchedule([
      makeBookingRecord({ id: "confirmed-b1", customerName: "ConfirmedCustomer", status: "confirmed" }),
      makeBookingRecord({
        id: "cancelled-b2",
        customerName: "CancelledCustomer",
        status: "cancelled",
        startTime: new Date(thisMonday().getTime() + 2 * 60 * 60 * 1000).toISOString(),
        endTime: new Date(thisMonday().getTime() + 3 * 60 * 60 * 1000).toISOString(),
      }),
    ]);
    await waitFor(
      () => expect(screen.getByText("ConfirmedCustomer")).toBeInTheDocument(),
      { timeout: 3000 },
    );
    expect(screen.queryByText("CancelledCustomer")).toBeNull();
  });

  it("no_show bookings DO appear on the calendar (only cancelled are filtered)", async () => {
    await renderSchedule([
      makeBookingRecord({ id: "ns-b1", customerName: "NoShowCustomer", status: "no_show" }),
    ]);
    await waitFor(
      () => expect(screen.getByText("NoShowCustomer")).toBeInTheDocument(),
      { timeout: 3000 },
    );
  });

  it("pending bookings DO appear on the calendar", async () => {
    await renderSchedule([
      makeBookingRecord({ id: "pending-b1", customerName: "PendingCustomer", status: "pending" }),
    ]);
    await waitFor(
      () => expect(screen.getByText("PendingCustomer")).toBeInTheDocument(),
      { timeout: 3000 },
    );
  });

  it("empty appointments list renders calendar without errors", async () => {
    await renderSchedule([]);
    // Calendar should render (7 day columns at minimum) without crashing
    expect(document.body).not.toBeEmptyDOMElement();
  });

  it("booking outside the current week does not appear", async () => {
    // A booking 14 days in the future (next week + 1)
    const farFuture = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    farFuture.setHours(10, 0, 0, 0);
    await renderSchedule([
      makeBookingRecord({
        id: "far-b1",
        customerName: "FarFutureCustomer",
        status: "confirmed",
        startTime: farFuture.toISOString(),
        endTime: new Date(farFuture.getTime() + 3600000).toISOString(),
      }),
    ]);
    await waitFor(() => {
      expect(screen.queryByText("FarFutureCustomer")).toBeNull();
    }, { timeout: 3000 });
  });
});
