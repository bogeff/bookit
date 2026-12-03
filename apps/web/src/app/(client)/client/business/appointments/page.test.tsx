import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";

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
  default: ({
    value,
    onChange,
    placeholder,
  }: {
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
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
  addAppointment: "Add appointment",
  searchByCode: "Search by code",
  showPastAppointments: "Show past",
  hidePastAppointments: "Hide past",
  appointments: "Appointments",
  customer: "Customer",
  appointmentOn: "Date",
  employee: "Employee",
  services: "Services",
  confirmedOn: "Confirmed on",
  statusCol: "Status",
  // Use a distinct string so the modal heading is unambiguous
  updateAppointment: "Edit Appointment",
  cancel: "Cancel",
  cancelAppointment: "Cancel appointment",
  confirmRemoveDesc: "This action cannot be undone.",
  sendSmsNotification: "Send SMS notification to customer",
  cancelMessageLabel: "Message (optional)",
  cancelMessagePlaceholder: "Type a message…",
  yesCancel: "Yes, cancel",
  loadingLabel: "Processing...",
  appointmentCancelled: "Appointment cancelled",
  appointmentSaveFailed: "Save failed",
  appointmentSaved: "Saved",
  noUpcomingAppointments: "No upcoming appointments",
  bookingStatusConfirmed: "Confirmed",
  bookingStatusCancelled: "Cancelled",
  bookingStatusCancelledWithNotif: "Cancelled with notification",
  bookingStatusCancelledWithoutNotif: "Cancelled without notification",
  guestLabel: "Guest",
  save: "Save",
  confirm: "Confirm",
  chooseService: "Choose service",
  allEmployees: "All employees",
  staff: "Staff",
  phone: "Phone",
  notes: "Notes",
  selectDate: "Select date",
  selectTime: "Select time",
  closedOnDay: "Closed on this day",
  recurring: "Recurring",
  recurringFreq: "Frequency",
  recurringWeekly: "Weekly",
  recurringBiweekly: "Biweekly",
  recurringMonthly: "Monthly",
  recurringUntil: "Until",
  recurringFailed: "Some recurring appointments failed",
  recurringCreated: "Recurring appointments created",
  saveFailed: "Save failed",
  tryShowingPast: "Try showing past",
  phoneFormatHint: "Format: 07XXXXXXX",
  dateBlockedByVacation: "This date is blocked",
};

import AppointmentsPage from "./page";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeAppt(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return {
    id: "appt-1",
    startTime: future.toISOString(),
    endTime: new Date(future.getTime() + 60 * 60 * 1000).toISOString(),
    customerName: "TestCustomer",
    customerPhone: "+38970111222",
    service: { id: "svc-1", name: "Haircut" },
    serviceId: "svc-1",
    serviceSnapshot: { name: "Haircut" },
    staffId: "staff-1",
    notes: "",
    status: "confirmed",
    createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    bookingToken: "abc123def456",
    recurringGroupId: null,
    cancellationInitiator: null,
    ...overrides,
  };
}

function stubFetch(appts: Record<string, unknown>[] = [makeAppt()]) {
  const fetchMock = vi.fn((url: string) => {
      if (url === "/api/client/services") {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: [{ id: "svc-1", name: "Haircut", durationMinutes: 60 }],
            }),
        } as Response);
      }
      if (url === "/api/client/staff") {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: [{ id: "staff-1", firstName: "Ana", lastName: "Anova" }],
            }),
        } as Response);
      }
      if (url === "/api/client/business/hours") {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: {
                hours: [
                  { dayOfWeek: "monday",    openTime: "09:00", closeTime: "18:00" },
                  { dayOfWeek: "tuesday",   openTime: "09:00", closeTime: "18:00" },
                  { dayOfWeek: "wednesday", openTime: "09:00", closeTime: "18:00" },
                  { dayOfWeek: "thursday",  openTime: "09:00", closeTime: "18:00" },
                  { dayOfWeek: "friday",    openTime: "09:00", closeTime: "18:00" },
                ],
              },
            }),
        } as Response);
      }
      if ((url as string).includes("/api/client/appointments")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: appts }),
        } as Response);
      }
      if (url === "/api/client/business/closures") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: [] }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: [] }),
      } as Response);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function renderAndWait(appts?: Record<string, unknown>[]) {
  const fetchMock = stubFetch(appts);
  await act(async () => {
    render(<AppointmentsPage />);
  });
  // Wait for at least one appointment-related element or the empty state.
  // Use queryAllBy* (not queryBy*) everywhere — jsdom renders both mobile and
  // desktop layouts simultaneously, so many elements appear more than once and
  // singular queryBy* throws when it finds duplicates.
  await waitFor(
    () => {
      const loaded =
        screen.queryAllByLabelText("More actions").length > 0 ||
        screen.queryAllByText("No upcoming appointments").length > 0 ||
        screen.queryAllByText("Cancelled with notification").length > 0 ||
        screen.queryAllByText("TestCustomer").length > 0 ||
        screen.queryAllByText("CancelledCustomer").length > 0 ||
        screen.queryAllByText("ApiCancelledCustomer").length > 0;
      expect(loaded).toBe(true);
    },
    { timeout: 3000 },
  );
  return fetchMock;
}

/** Open a three-dot menu and click the Cancel option to open the cancel modal.
 *  jsdom renders both mobile and desktop layouts simultaneously, so each row
 *  gets TWO "More actions" buttons and TWO dropdown "Cancel" entries.
 *  We always pick [0] to stay consistent. */
async function openCancelModal() {
  await renderAndWait();
  const moreBtns = await screen.findAllByLabelText("More actions");
  // Click the first three-dot button (mobile list item)
  fireEvent.click(moreBtns[0]);
  // Wait for the dropdown to open: there are now multiple "Cancel" entries
  const cancelEntries = await screen.findAllByText("Cancel");
  // Click the first "Cancel" in the dropdown list (inside the open dropdown)
  fireEvent.click(cancelEntries[0]);
  // Wait for the cancel modal to appear
  await waitFor(() => expect(screen.getByText("Yes, cancel")).toBeInTheDocument());
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── Issue 16 — three-dot action menu ─────────────────────────────────────────

describe("Issue 16 — three-dot action menu", () => {
  it("renders 'More actions' buttons for each future confirmed appointment", async () => {
    await renderAndWait();
    // jsdom shows both mobile and desktop layouts — expect at least 1 per appointment
    await waitFor(() =>
      expect(screen.queryAllByLabelText("More actions").length).toBeGreaterThan(0),
    );
  });

  it("clicking the three-dot button reveals Edit and Cancel dropdown items", async () => {
    await renderAndWait();
    const moreBtns = await screen.findAllByLabelText("More actions");
    fireEvent.click(moreBtns[0]);
    await waitFor(() => {
      // findAllByText handles the duplicate from mobile+desktop layouts
      expect(screen.queryAllByText("Edit Appointment").length).toBeGreaterThan(0);
      expect(screen.queryAllByText("Cancel").length).toBeGreaterThan(0);
    });
  });

  it("clicking 'Edit Appointment' inside the dropdown opens the edit modal", async () => {
    await renderAndWait();
    const moreBtns = await screen.findAllByLabelText("More actions");
    fireEvent.click(moreBtns[0]);
    const editBtns = await screen.findAllByText("Edit Appointment");
    fireEvent.click(editBtns[0]);
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: /edit appointment/i }),
      ).toBeInTheDocument(),
    );
  });

  it("clicking outside the open dropdown closes it", async () => {
    await renderAndWait();
    const moreBtns = await screen.findAllByLabelText("More actions");
    fireEvent.click(moreBtns[0]);
    // Confirm dropdown is open
    await waitFor(() =>
      expect(screen.queryAllByText("Edit Appointment").length).toBeGreaterThan(0),
    );
    // Simulate click outside
    fireEvent.mouseDown(document.body);
    await waitFor(() => {
      expect(screen.queryAllByText("Edit Appointment")).toHaveLength(0);
    });
  });

  it("past/cancelled appointments do NOT show the three-dot button", async () => {
    const past = makeAppt({
      id: "past-1",
      startTime: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      endTime:   new Date(Date.now() - 3 * 24 * 60 * 60 * 1000 + 3600000).toISOString(),
    });
    const cancelled = makeAppt({
      id: "can-1",
      status: "cancelled",
      cancellationInitiator: "business",
    });
    await renderAndWait([past, cancelled]);
    // Toggle show-past to reveal past row
    fireEvent.click(screen.getByRole("switch", { name: /show past/i }));
    await waitFor(() =>
      expect(screen.queryAllByLabelText("More actions")).toHaveLength(0),
    );
  });

  it("second appointment also gets its own three-dot button", async () => {
    const appt2 = makeAppt({
      id: "appt-2",
      customerName: "SecondCustomer",
      startTime: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      endTime:   new Date(Date.now() + 14 * 24 * 60 * 60 * 1000 + 3600000).toISOString(),
    });
    await renderAndWait([makeAppt(), appt2]);
    await waitFor(() =>
      // Two appointments × two layouts = 4 buttons
      expect(screen.queryAllByLabelText("More actions").length).toBeGreaterThanOrEqual(2),
    );
  });
});

// ─── Issue 18 — SMS-capable cancel modal ──────────────────────────────────────

describe("Issue 18 — SMS cancel modal", () => {
  it("cancel modal shows an SMS notification toggle", async () => {
    await openCancelModal();
    expect(screen.getByText("Send SMS notification to customer")).toBeInTheDocument();
  });

  it("SMS toggle is ON by default (aria-checked=true)", async () => {
    await openCancelModal();
    expect(screen.getByRole("switch", { name: /SMS/i })).toHaveAttribute("aria-checked", "true");
  });

  it("message textarea is visible when SMS is enabled", async () => {
    await openCancelModal();
    expect(screen.getByPlaceholderText("Type a message…")).toBeInTheDocument();
  });

  it("toggling SMS off hides the message textarea", async () => {
    await openCancelModal();
    fireEvent.click(screen.getByRole("switch", { name: /SMS/i }));
    await waitFor(() =>
      expect(screen.queryByPlaceholderText("Type a message…")).toBeNull(),
    );
  });

  it("SMS toggle reflects aria-checked=false after being turned off", async () => {
    await openCancelModal();
    fireEvent.click(screen.getByRole("switch", { name: /SMS/i }));
    await waitFor(() =>
      expect(screen.getByRole("switch", { name: /SMS/i })).toHaveAttribute("aria-checked", "false"),
    );
  });

  it("confirming with SMS ON sends PATCH with sendSmsNotification=true", async () => {
    await openCancelModal();

    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: {} }),
      } as Response),
    );
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      fireEvent.click(screen.getByText("Yes, cancel"));
    });

    await waitFor(() => {
      const patchCall = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(
        ([url, opts]) =>
          url.includes("appt-1") && opts?.method === "PATCH",
      );
      expect(patchCall).toBeDefined();
      const body = JSON.parse(patchCall![1].body as string);
      expect(body.status).toBe("cancelled");
      expect(body.sendSmsNotification).toBe(true);
    });
  });

  it("confirming with SMS OFF sends PATCH with sendSmsNotification=false", async () => {
    await openCancelModal();
    fireEvent.click(screen.getByRole("switch", { name: /SMS/i }));

    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: {} }),
      } as Response),
    );
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      fireEvent.click(screen.getByText("Yes, cancel"));
    });

    await waitFor(() => {
      const patchCall = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(
        ([url, opts]) =>
          url.includes("appt-1") && opts?.method === "PATCH",
      );
      expect(patchCall).toBeDefined();
      const body = JSON.parse(patchCall![1].body as string);
      expect(body.sendSmsNotification).toBe(false);
    });
  });

  it("custom message is included in the PATCH body when typed", async () => {
    await openCancelModal();
    fireEvent.change(screen.getByPlaceholderText("Type a message…"), {
      target: { value: "Sorry for the inconvenience!" },
    });

    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: {} }),
      } as Response),
    );
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      fireEvent.click(screen.getByText("Yes, cancel"));
    });

    await waitFor(() => {
      const patchCall = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(
        ([url, opts]) =>
          url.includes("appt-1") && opts?.method === "PATCH",
      );
      expect(patchCall).toBeDefined();
      const body = JSON.parse(patchCall![1].body as string);
      expect(body.smsMessage).toBe("Sorry for the inconvenience!");
    });
  });

  it("blank custom message is NOT sent in the PATCH body (omitted when empty)", async () => {
    await openCancelModal();
    // Leave the textarea empty — smsMessage should not be included

    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: {} }),
      } as Response),
    );
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      fireEvent.click(screen.getByText("Yes, cancel"));
    });

    await waitFor(() => {
      const patchCall = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(
        ([url, opts]) =>
          url.includes("appt-1") && opts?.method === "PATCH",
      );
      expect(patchCall).toBeDefined();
      const body = JSON.parse(patchCall![1].body as string);
      expect(body.smsMessage).toBeUndefined();
    });
  });

  it("does NOT use DELETE — cancel always goes via PATCH", async () => {
    await openCancelModal();

    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: {} }),
      } as Response),
    );
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      fireEvent.click(screen.getByText("Yes, cancel"));
    });

    await waitFor(() => {
      const deleteCalls = (fetchMock.mock.calls as unknown as [string, RequestInit][]).filter(
        ([, opts]) => opts?.method === "DELETE",
      );
      expect(deleteCalls).toHaveLength(0);
    });
  });
});

// ─── Issue 19 — cancelled appointments stay visible ───────────────────────────

describe("Issue 19 — cancelled appointments stay visible and fade", () => {
  /** Open cancel modal, optionally toggle SMS, then confirm cancel. */
  async function confirmCancel(smsOn = true) {
    await renderAndWait();
    const moreBtns = await screen.findAllByLabelText("More actions");
    fireEvent.click(moreBtns[0]);
    const cancelEntries = await screen.findAllByText("Cancel");
    fireEvent.click(cancelEntries[0]);
    await waitFor(() => expect(screen.getByText("Yes, cancel")).toBeInTheDocument());

    if (!smsOn) fireEvent.click(screen.getByRole("switch", { name: /SMS/i }));

    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: {} }),
        } as Response),
      ),
    );

    await act(async () => {
      fireEvent.click(screen.getByText("Yes, cancel"));
    });
  }

  it("appointment remains in the DOM after cancellation (not removed)", async () => {
    await confirmCancel();
    await waitFor(() =>
      expect(screen.queryAllByText("TestCustomer").length).toBeGreaterThan(0),
    );
  });

  it("shows 'Cancelled with notification' chip when SMS was ON", async () => {
    await confirmCancel(true);
    await waitFor(() =>
      expect(
        screen.queryAllByText("Cancelled with notification").length,
      ).toBeGreaterThan(0),
    );
  });

  it("shows 'Cancelled without notification' chip when SMS was OFF", async () => {
    await confirmCancel(false);
    await waitFor(() =>
      expect(
        screen.queryAllByText("Cancelled without notification").length,
      ).toBeGreaterThan(0),
    );
  });

  it("the three-dot button disappears after cancellation", async () => {
    await confirmCancel();
    await waitFor(() =>
      expect(screen.queryAllByLabelText("More actions")).toHaveLength(0),
    );
  });

  it("success toast is shown after cancellation", async () => {
    await confirmCancel();
    await waitFor(() =>
      expect(screen.getByTestId("toast")).toHaveTextContent(
        "Appointment cancelled",
      ),
    );
  });

  it("API-loaded future cancelled booking shows 'Cancelled with notification'", async () => {
    const apiCancelled = makeAppt({
      id: "api-can-1",
      customerName: "ApiCancelledCustomer",
      status: "cancelled",
      cancellationInitiator: "business",
    });
    await renderAndWait([apiCancelled]);
    await waitFor(() =>
      expect(
        screen.queryAllByText("Cancelled with notification").length,
      ).toBeGreaterThan(0),
    );
  });

  it("API-loaded future cancelled-by-customer shows 'Cancelled without notification'", async () => {
    const apiCancelledByCust = makeAppt({
      id: "api-can-2",
      customerName: "ApiCancelledCustomer",
      status: "cancelled",
      cancellationInitiator: "customer",
    });
    await renderAndWait([apiCancelledByCust]);
    await waitFor(() =>
      expect(
        screen.queryAllByText("Cancelled without notification").length,
      ).toBeGreaterThan(0),
    );
  });

  it("cancelled row has opacity class applied", async () => {
    await confirmCancel();
    await waitFor(() => {
      // Desktop table rows get opacity-40 on cancelled; mobile list items get opacity-60
      const fadedRows = document.querySelectorAll(
        "tr.opacity-40, li.opacity-60",
      );
      expect(fadedRows.length).toBeGreaterThan(0);
    });
  });
});

// ─── The merged screen: states, selection and filters ─────────────────────────

/** Every request rejects — the shape of an unreachable API. */
function stubFailingFetch() {
  const fetchMock = vi.fn(() => Promise.reject(new Error("network down")));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("A failed load is not an empty list", () => {
  it("renders the error state, not 'no appointments'", async () => {
    stubFailingFetch();
    await act(async () => {
      render(<AppointmentsPage />);
    });
    await waitFor(() =>
      expect(screen.getByText("Could not load appointments")).toBeInTheDocument(),
    );
    // IMP-41: the whole point. A two-week outage read as "no bookings".
    expect(screen.queryByText("No upcoming appointments")).toBeNull();
  });

  it("announces the failure to assistive tech", async () => {
    stubFailingFetch();
    await act(async () => {
      render(<AppointmentsPage />);
    });
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
  });

  it("offers a retry that refetches", async () => {
    const failing = stubFailingFetch();
    await act(async () => {
      render(<AppointmentsPage />);
    });
    await waitFor(() => expect(screen.getByText("Try again")).toBeInTheDocument());
    const before = failing.mock.calls.length;

    await act(async () => {
      fireEvent.click(screen.getByText("Try again"));
    });
    expect(failing.mock.calls.length).toBeGreaterThan(before);
  });
});

describe("Bulk selection", () => {
  const second = () =>
    makeAppt({
      id: "appt-2",
      customerName: "SecondCustomer",
      bookingToken: "zzz999",
      startTime: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    });

  it("shows no bulk bar until something is selected", async () => {
    await renderAndWait([makeAppt(), second()]);
    expect(screen.queryByText(/selected/i)).toBeNull();
  });

  it("counts the selection and cancels every selected row", async () => {
    const fetchMock = await renderAndWait([makeAppt(), second()]);
    // Both layouts render, so index-based lookup would hit a phone card.
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Select all"));
    });
    expect(screen.getByText(/2 selected/i)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByText("Cancel appointments"));
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Yes, cancel"));
    });

    await waitFor(() => {
      const patches = (fetchMock as unknown as { mock: { calls: unknown[][] } }).mock.calls.filter(
        (c) => (c[1] as { method?: string } | undefined)?.method === "PATCH",
      );
      expect(patches).toHaveLength(2);
    });
  });

  it("clears the selection on request", async () => {
    await renderAndWait([makeAppt(), second()]);
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Select all"));
    });
    expect(screen.getByText(/2 selected/i)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByText("Clear selection"));
    });
    expect(screen.queryByText(/selected/i)).toBeNull();
  });
});

describe("Filters", () => {
  it("narrows by status", async () => {
    await renderAndWait([
      makeAppt(),
      makeAppt({ id: "appt-2", customerName: "SecondCustomer", status: "pending" }),
    ]);
    expect(screen.queryAllByText("TestCustomer").length).toBeGreaterThan(0);

    await act(async () => {
      fireEvent.change(screen.getByLabelText("Status"), { target: { value: "pending" } });
    });
    await waitFor(() => expect(screen.queryAllByText("TestCustomer")).toHaveLength(0));
    expect(screen.queryAllByText("SecondCustomer").length).toBeGreaterThan(0);
  });

  it("says so when a filter leaves nothing", async () => {
    await renderAndWait([makeAppt()]);
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Status"), { target: { value: "no_show" } });
    });
    await waitFor(() =>
      expect(screen.getByText("No upcoming appointments")).toBeInTheDocument(),
    );
  });
});
