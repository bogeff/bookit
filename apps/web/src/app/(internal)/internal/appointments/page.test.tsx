import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

// ─────────────────────────────────────────────────────────────────────────────
// The internal appointments page, exercised only around saving an edit.
//
// DISC-18 gave PATCH /internal/appointments/:id a 409 it never used to return,
// and this modal closed on *every* response — success or not. A refused move
// therefore looked like a save that had silently declined to move anything.
// These tests pin the three outcomes: refused as a conflict, refused for some
// other reason, and saved.
// ─────────────────────────────────────────────────────────────────────────────

vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ lang: "en", t: MOCK_T }),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/components/DatePicker", () => ({
  default: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <input data-testid="date-picker" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

const MOCK_T: Record<string, string> = {
  // A distinct string per key, so an assertion cannot pass on the fallback.
  updateAppointment: "Edit Appointment",
  slotAlreadyBooked: "This time slot is already booked.",
  appointmentSaveFailed: "Failed to save appointment",
  save: "Save",
  back: "Back",
  customerCol: "Customer",
  phoneCol: "Phone",
  notes: "Notes",
  selectTime: "Time",
  dateFromPlaceholder: "Date",
  loadingLabel: "Saving…",
};

import AppointmentsPage from "./page";

// An upcoming confirmed booking, so the row offers the actions menu at all
// (`canAct` hides it for anything cancelled, no-show or already past).
const APPOINTMENT = {
  id: "11111111-1111-1111-1111-111111111111",
  startsAt: "2099-07-15T09:00:00.000Z",
  bookedAt: "2026-07-01T09:00:00.000Z",
  status: "confirmed",
  depositAmount: null,
  servicePrice: 500,
  customerName: "Ана",
  customerPhone: "+38970123456",
  serviceName: "Стрижење",
  staffName: "Мери Петрова",
  businessName: "Салон Мир",
  businessId: "biz-1",
  bookingToken: null,
  cancellationInitiator: null,
};

const fetchMock = vi.fn();

// jsdom ships no IntersectionObserver, and the page attaches one on mount for
// its infinite scroll. Nothing here scrolls, so it only has to exist.
class NoopIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return []; }
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", NoopIntersectionObserver);
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  // The list load, which every render does first.
  fetchMock.mockResolvedValue({
    json: async () => ({ items: [APPOINTMENT], total: 1, hasMore: false }),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// Renders, waits for the list, and opens the edit modal from the row menu.
// Both the mobile card list and the desktop table render under jsdom, so each
// control appears twice — the first is as good as the second.
async function openEditModal() {
  render(<AppointmentsPage />);
  await waitFor(() => expect(screen.getAllByText("Салон Мир").length).toBeGreaterThan(0));

  // The kebab button carries no accessible name, so reach it by its row.
  const menuButtons = screen
    .getAllByRole("button")
    .filter((b) => b.querySelector('path[d^="M12 5v.01"]'));
  expect(menuButtons.length).toBeGreaterThan(0);
  await act(async () => { fireEvent.click(menuButtons[0]); });

  await act(async () => { fireEvent.click(screen.getAllByText("Edit Appointment")[1]); });
  await waitFor(() => expect(screen.getByDisplayValue("+38970123456")).toBeTruthy());
}

// Queues the PATCH response the save will receive.
function respondToSaveWith(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce({ status, json: async () => body });
}

async function save() {
  await act(async () => { fireEvent.click(screen.getByText("Save")); });
}

// The modal is open exactly while its own heading is on screen.
const modalIsOpen = () => screen.queryByRole("heading", { name: "Edit Appointment" }) !== null;

describe("internal appointments — saving an edit", () => {
  it("keeps the modal open and names the conflict when the slot is taken", async () => {
    await openEditModal();
    respondToSaveWith(409, { success: false, error: { code: "SLOT_CONFLICT" } });

    await save();

    expect(await screen.findByText("This time slot is already booked.")).toBeTruthy();
    // The whole point: the admin can still correct the time.
    expect(modalIsOpen()).toBe(true);
  });

  it("reports any other refusal in the modal rather than closing on it", async () => {
    await openEditModal();
    respondToSaveWith(500, { success: false, error: { code: "INTERNAL" } });

    await save();

    expect(await screen.findByText("Failed to save appointment")).toBeTruthy();
    expect(modalIsOpen()).toBe(true);
  });

  it("reports a dead connection the same way", async () => {
    await openEditModal();
    fetchMock.mockRejectedValueOnce(new Error("network down"));

    await save();

    expect(await screen.findByText("Failed to save appointment")).toBeTruthy();
    expect(modalIsOpen()).toBe(true);
  });

  it("closes on success, with no error left behind", async () => {
    await openEditModal();
    respondToSaveWith(200, { success: true, data: { id: APPOINTMENT.id } });

    await save();

    await waitFor(() => expect(modalIsOpen()).toBe(false));
    expect(screen.queryByText("This time slot is already booked.")).toBeNull();
    expect(screen.queryByText("Failed to save appointment")).toBeNull();
  });

  it("clears a previous conflict when the corrected time is accepted", async () => {
    await openEditModal();
    respondToSaveWith(409, { success: false, error: { code: "SLOT_CONFLICT" } });
    await save();
    expect(await screen.findByText("This time slot is already booked.")).toBeTruthy();

    // Pick a different time and save again — the stale message must not linger.
    const timeInput = screen.getByDisplayValue("11:00");
    await act(async () => { fireEvent.change(timeInput, { target: { value: "16:00" } }); });
    respondToSaveWith(200, { success: true, data: { id: APPOINTMENT.id } });
    await save();

    await waitFor(() => expect(modalIsOpen()).toBe(false));
    expect(screen.queryByText("This time slot is already booked.")).toBeNull();
  });

  it("sends the edited window as Skopje date and time", async () => {
    await openEditModal();
    respondToSaveWith(200, { success: true, data: { id: APPOINTMENT.id } });

    await save();

    const patchCall = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(patchCall).toBeTruthy();
    const body = JSON.parse((patchCall![1] as RequestInit).body as string);
    // 09:00Z on 15 July is 11:00 in Skopje; the form is seeded from the row and
    // resubmits that wall clock, which the API must read back as the same
    // instant rather than a move. → FIX-22, DISC-18
    expect(body.date).toBe("2099-07-15");
    expect(body.time).toBe("11:00");
  });
});
