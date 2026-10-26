import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import type { Server } from "http";
import type { AddressInfo } from "net";

// ─────────────────────────────────────────────────────────────────────────────
// HTTP integration tests for PATCH /api/v1/client/appointments/:id, booted
// through createApp() on an ephemeral port — the same shape as
// internal-appointments.integration.test.ts. Only Prisma and the SMS transport
// are mocked, so auth, the client role check and tenantGuard all run for real.
//
// The subject is FEAT-30: the reschedule notification. This endpoint has
// recomputed the time window since it was written and has never said a word
// about it to the customer — it texted only on its cancellation branch. The
// tests below pin which edits speak and which stay quiet, because the quiet
// cases are the ones that would otherwise text somebody for nothing: the edit
// form resubmits the whole appointment on every save, so a note change arrives
// looking much like a move.
// ─────────────────────────────────────────────────────────────────────────────

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.$transaction = vi.fn((fn: any) => (typeof fn === "function" ? fn(self) : Promise.all(fn)));
  self.booking = { findFirst: vi.fn(), update: vi.fn() };
  self.business = { findUnique: vi.fn() };
  self.service = { findFirst: vi.fn() };
  self.auditLog = { create: vi.fn().mockResolvedValue({}) };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));
vi.mock("../services/notification.service", () => ({ sendSms: vi.fn().mockResolvedValue(true) }));
vi.mock("../services/app-notifications.service", () => ({
  getBellNotifications: vi.fn(),
  getUnreadCount: vi.fn(),
  markAsRead: vi.fn(),
  markAllAsRead: vi.fn(),
  checkAndNotifyOnboardingComplete: vi.fn().mockResolvedValue(undefined),
}));

import { createApp } from "../app";
import { signAccessToken } from "../lib/jwt";
import { sendSms } from "../services/notification.service";

const sendSmsMock = vi.mocked(sendSms);

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const BUSINESS_ID = "biz-1";
const STAFF_ID = "22222222-2222-2222-2222-222222222222";
const OTHER_STAFF_ID = "33333333-3333-3333-3333-333333333333";
const BOOKING_ID = "11111111-1111-1111-1111-111111111111";
const OWNER = { sub: "owner-1", role: "clientAdmin" as const, businessId: BUSINESS_ID };

// A 45-minute appointment at 14:30 Skopje summer time (12:30Z).
function existingBooking(startIso = "2026-07-15T12:30:00.000Z", durationMinutes = 45) {
  const startTime = new Date(startIso);
  return {
    id: BOOKING_ID,
    businessId: BUSINESS_ID,
    staffId: STAFF_ID,
    serviceId: "svc-1",
    startTime,
    endTime: new Date(startTime.getTime() + durationMinutes * 60_000),
    customerName: "Ана",
    customerPhone: "+38970123456",
    status: "confirmed",
    serviceSnapshot: { name: "Стрижење", price: 500, durationMinutes },
  };
}

// The handler's own lookup and the overlap probe both go through
// booking.findFirst. They are told apart by their `where`: the lookup asks for
// one id, the probe passes `id: { not: … }` to exclude the booking from its own
// old slot. Nothing here ever conflicts unless a test says so.
let lookupResult: unknown = null;
let conflictResult: unknown = null;

// The SMS is void-ed rather than awaited, so give its microtask a turn before
// reading the mock.
const flush = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  vi.clearAllMocks();
  lookupResult = existingBooking();
  conflictResult = null;
  mockPrisma.auditLog.create.mockResolvedValue({});
  mockPrisma.booking.findFirst.mockImplementation(({ where }: any) =>
    Promise.resolve(typeof where.id === "string" ? lookupResult : conflictResult)
  );
  mockPrisma.business.findUnique.mockResolvedValue({
    allowDoubleBooking: false,
    name: "Салон Мир",
  });
  mockPrisma.booking.update.mockImplementation(({ data }: any) =>
    Promise.resolve({ id: BOOKING_ID, ...data })
  );
});

async function patch(body: unknown, as = OWNER) {
  const res = await fetch(`${baseUrl}/api/v1/client/appointments/${BOOKING_ID}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${signAccessToken(as)}`,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { success?: boolean; error?: { code: string } };
  return { status: res.status, json };
}

// ── The move that speaks ────────────────────────────────────────────────────

describe("PATCH /api/v1/client/appointments/:id — reschedule SMS", () => {
  it("texts the customer the new Skopje date and time", async () => {
    const { status } = await patch({
      date: "2026-07-20",
      time: "08:00",
      sendSmsNotification: true,
    });
    await flush();

    expect(status).toBe(200);
    expect(sendSmsMock).toHaveBeenCalledTimes(1);
    const [to, template, vars] = sendSmsMock.mock.calls[0];
    expect(to).toBe("+38970123456");
    expect(template).toBe("BOOKING_RESCHEDULED");
    // The new window, formatted in Europe/Skopje: 06:00Z is 08:00 CEST. The
    // formatter pins the zone, so this holds whatever the host is set to.
    expect(vars).toEqual({
      serviceName: "Стрижење",
      date: "20 јули",
      time: "08:00",
      businessName: "Салон Мир",
    });
  });

  it("reads the submitted wall clock as Skopje winter time too", async () => {
    lookupResult = existingBooking("2026-01-15T09:00:00.000Z");

    await patch({ date: "2026-01-15", time: "14:30", sendSmsNotification: true });
    await flush();

    // 13:30Z is 14:30 CET — the message must quote the wall clock the customer
    // was given, not the UTC instant it is stored as.
    expect(sendSmsMock.mock.calls[0][2]).toMatchObject({ date: "15 јануари", time: "14:30" });
  });

  it("quotes the new service when the service changed as well", async () => {
    mockPrisma.service.findFirst.mockResolvedValue({
      id: "44444444-4444-4444-4444-444444444444",
      businessId: BUSINESS_ID,
      name: "Боење",
      price: 1200,
      durationMinutes: 90,
      isActive: true,
    });

    await patch({
      serviceId: "44444444-4444-4444-4444-444444444444",
      date: "2026-07-20",
      time: "08:00",
      sendSmsNotification: true,
    });
    await flush();

    expect(sendSmsMock.mock.calls[0][2]).toMatchObject({
      serviceName: "Боење",
      date: "20 јули",
      time: "08:00",
    });
  });
});

// ── The edits that stay quiet ───────────────────────────────────────────────

describe("PATCH /api/v1/client/appointments/:id — when nothing is sent", () => {
  it("stays silent for a name-only edit, flag or no flag", async () => {
    const { status } = await patch({ customerName: "Марија", sendSmsNotification: true });
    await flush();

    expect(status).toBe(200);
    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("stays silent for a notes-and-phone edit", async () => {
    await patch({
      notes: "allergic to peroxide",
      customerPhone: "+38970999888",
      sendSmsNotification: true,
    });
    await flush();

    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("stays silent when the business did not ask for an SMS", async () => {
    await patch({ date: "2026-07-20", time: "08:00" });
    await flush();

    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("stays silent when only the staff member changed", async () => {
    // A reassignment re-occupies the slot, so the overlap check still runs —
    // but the appointment has not moved and the template says nothing about
    // who performs it, so the customer would get their own time read back.
    await patch({ staffId: OTHER_STAFF_ID, sendSmsNotification: true });
    await flush();

    expect(mockPrisma.business.findUnique).toHaveBeenCalled(); // slot was re-checked
    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("stays silent when only the duration changed", async () => {
    await patch({ durationMinutes: 60, sendSmsNotification: true });
    await flush();

    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("stays silent when the submitted window is the one already stored", async () => {
    // 14:30 Skopje on 15 July is 12:30Z, which is what this booking holds.
    await patch({
      date: "2026-07-15",
      time: "14:30",
      notes: "called ahead",
      sendSmsNotification: true,
    });
    await flush();

    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("stays silent when the booking has no phone number", async () => {
    lookupResult = { ...existingBooking(), customerPhone: null };

    const { status } = await patch({
      date: "2026-07-20",
      time: "08:00",
      sendSmsNotification: true,
    });
    await flush();

    expect(status).toBe(200);
    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("stays silent when the reschedule was refused as a conflict", async () => {
    conflictResult = { id: "someone-elses-booking" };

    const { status, json } = await patch({
      date: "2026-07-20",
      time: "08:00",
      sendSmsNotification: true,
    });
    await flush();

    expect(status).toBe(409);
    expect(json.error?.code).toBe("SLOT_CONFLICT");
    // Nothing moved, so nothing to announce.
    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("still texts the cancellation template on the cancellation branch", async () => {
    mockPrisma.booking.update.mockResolvedValue({
      id: BOOKING_ID,
      status: "cancelled",
      business: { name: "Салон Мир" },
    });

    await patch({ status: "cancelled", sendSmsNotification: true });
    await flush();

    expect(sendSmsMock).toHaveBeenCalledTimes(1);
    expect(sendSmsMock.mock.calls[0][1]).toBe("BOOKING_CANCELLED_BY_BUSINESS");
  });
});
