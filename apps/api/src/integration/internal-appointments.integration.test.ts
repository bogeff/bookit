import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import type { Server } from "http";
import type { AddressInfo } from "net";

// ─────────────────────────────────────────────────────────────────────────────
// HTTP integration tests for PATCH /api/v1/internal/appointments/:id, booted
// through createApp() on an ephemeral port — the same shape as
// security.integration.test.ts. Only Prisma and the SMS transport are mocked.
//
// The reschedule logic lives inline in the route, not in a service, so an
// absolute-instant assertion over HTTP is the only way to pin it. Every
// expected value below is an exact UTC instant, which is correct on any host
// timezone — that is the point. The handler used to build the new start with
// `new Date(y, mo - 1, d, h, min)`, so on the UTC containers production runs
// it stored the Skopje wall clock as though it were UTC: one hour late in
// winter, two in summer. → FIX-22
// ─────────────────────────────────────────────────────────────────────────────

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  // The handler's check-and-write runs inside $transaction, so the callback is
  // handed the same mock object it would otherwise call directly.
  self.$transaction = vi.fn((fn: any) => fn(self));
  self.booking = { findUnique: vi.fn(), update: vi.fn(), findFirst: vi.fn() };
  self.business = { findUnique: vi.fn() };
  self.auditLog = { create: vi.fn().mockResolvedValue({}) };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));
vi.mock("../services/notification.service", () => ({ sendSms: vi.fn().mockResolvedValue(true) }));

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

const ADMIN = { sub: "admin-1", role: "internalAdmin" as const };
const BOOKING_ID = "11111111-1111-1111-1111-111111111111";
const STAFF_ID = "22222222-2222-2222-2222-222222222222";

// A 45-minute appointment, so the duration is distinguishable from the
// defaults the handler would fall back to if it ever stopped preserving it.
function existingBooking(startIso: string, durationMinutes = 45) {
  const startTime = new Date(startIso);
  return {
    id: BOOKING_ID,
    businessId: "biz-1",
    staffId: STAFF_ID,
    startTime,
    endTime: new Date(startTime.getTime() + durationMinutes * 60_000),
    customerName: "Ана",
    customerPhone: "+38970123456",
    status: "confirmed",
    serviceSnapshot: { name: "Стрижење", price: 500, durationMinutes },
    business: { name: "Салон Мир" },
    service: { name: "Стрижење" },
  };
}

// The SMS the handler fires is void-ed, not awaited, so the assertion has to
// wait for the microtask it was queued on before reading the mock.
const flush = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.auditLog.create.mockResolvedValue({});
  mockPrisma.$transaction.mockImplementation((fn: any) => fn(mockPrisma));
  mockPrisma.business.findUnique.mockResolvedValue({ allowDoubleBooking: false });
  mockPrisma.booking.findFirst.mockResolvedValue(null);
  mockPrisma.booking.update.mockImplementation(({ data }: any) =>
    Promise.resolve({ id: BOOKING_ID, ...data })
  );
});

async function patch(body: unknown) {
  const res = await fetch(`${baseUrl}/api/v1/internal/appointments/${BOOKING_ID}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${signAccessToken(ADMIN)}`,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { success?: boolean; error?: { code: string } };
  return { status: res.status, json };
}

// The data Prisma was asked to write, which is what actually matters here.
function writtenData() {
  expect(mockPrisma.booking.update).toHaveBeenCalledTimes(1);
  return mockPrisma.booking.update.mock.calls[0][0].data;
}

describe("PATCH /api/v1/internal/appointments/:id — reschedule", () => {
  it("reads the submitted date and time as Skopje winter time (UTC+1)", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-01-15T09:00:00.000Z")
    );

    const { status } = await patch({ date: "2026-01-15", time: "14:30" });

    expect(status).toBe(200);
    // 14:30 in Skopje on 15 January is 13:30 UTC — not 14:30 UTC.
    expect(writtenData().startTime.toISOString()).toBe("2026-01-15T13:30:00.000Z");
  });

  it("reads the submitted date and time as Skopje summer time (UTC+2)", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );

    await patch({ date: "2026-07-15", time: "14:30" });

    // Same wall clock, two hours' offset: CEST.
    expect(writtenData().startTime.toISOString()).toBe("2026-07-15T12:30:00.000Z");
  });

  it("keeps the appointment's own duration rather than the service default", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z", 45)
    );

    await patch({ date: "2026-07-20", time: "08:00" });

    const data = writtenData();
    expect(data.startTime.toISOString()).toBe("2026-07-20T06:00:00.000Z");
    expect(data.endTime.toISOString()).toBe("2026-07-20T06:45:00.000Z");
    expect(data.endTime.getTime() - data.startTime.getTime()).toBe(45 * 60_000);
  });

  it("gets the DST changeover right — 03:30 on spring-forward day is already CEST", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-03-01T09:00:00.000Z", 30)
    );

    // Skopje springs forward at 02:00 → 03:00 local on 2026-03-29.
    await patch({ date: "2026-03-29", time: "03:30" });

    expect(writtenData().startTime.toISOString()).toBe("2026-03-29T01:30:00.000Z");
  });

  it("leaves the time window alone for a name-only edit", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );

    await patch({ customerName: "Марија" });

    const data = writtenData();
    expect(data).toEqual({ customerName: "Марија" });
    expect(data.startTime).toBeUndefined();
    expect(data.endTime).toBeUndefined();
  });

  it("takes a date with no time, keeping the stored wall clock", async () => {
    // 09:00Z on 15 July is 11:00 in Skopje. A date-only move keeps 11:00 and
    // lands on the new day. Requiring both halves meant this was accepted with
    // a 200 and then silently ignored. → DISC-18
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );

    await patch({ date: "2026-07-20", notes: "moved by phone" });

    const data = writtenData();
    expect(data.startTime.toISOString()).toBe("2026-07-20T09:00:00.000Z");
    expect(data.notes).toBe("moved by phone");
  });

  it("takes a time with no date, keeping the stored day", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );

    await patch({ time: "16:00" });

    // Same Skopje day, new wall clock: 16:00 CEST is 14:00Z.
    expect(writtenData().startTime.toISOString()).toBe("2026-07-15T14:00:00.000Z");
  });

  it("404s for an unknown booking without writing anything", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(null);

    const { status, json } = await patch({ date: "2026-07-20", time: "08:00" });

    expect(status).toBe(404);
    expect(json.error?.code).toBe("NOT_FOUND");
    expect(mockPrisma.booking.update).not.toHaveBeenCalled();
  });

  it("403s for a clientAdmin — this router is internal-only", async () => {
    const res = await fetch(`${baseUrl}/api/v1/internal/appointments/${BOOKING_ID}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${signAccessToken({
          sub: "client-1",
          role: "clientAdmin",
          businessId: "biz-1",
        })}`,
      },
      body: JSON.stringify({ date: "2026-07-20", time: "08:00" }),
    });

    expect(res.status).toBe(403);
    expect(mockPrisma.booking.findUnique).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// DISC-18 — a platform admin is not above the business's overbooking policy.
//
// This endpoint wrote the new window straight through: no transaction, no
// conflict query, allowDoubleBooking never consulted. Its client twin has
// always re-checked a moved slot, so an internal admin could stack two
// appointments on one staff member at a business that had overbooking off —
// and the flag table in Manual-Booking-and-Rescheduling did not hold here.
// The business's own flag decides, never the caller's role. → ADR-0009
// ─────────────────────────────────────────────────────────────────────────────

describe("PATCH /api/v1/internal/appointments/:id — overlap", () => {
  it("refuses a move into an occupied slot and writes nothing", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );
    mockPrisma.booking.findFirst.mockResolvedValue({ id: "other-booking" });

    const { status, json } = await patch({ date: "2026-07-20", time: "08:00" });

    expect(status).toBe(409);
    expect(json.error?.code).toBe("SLOT_CONFLICT");
    expect(mockPrisma.booking.update).not.toHaveBeenCalled();
  });

  it("searches that staff member's active bookings over the new window, excluding this one", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z", 45)
    );

    await patch({ date: "2026-07-20", time: "08:00" });

    expect(mockPrisma.booking.findFirst).toHaveBeenCalledTimes(1);
    // 08:00 CEST is 06:00Z; the 45-minute duration carries over.
    expect(mockPrisma.booking.findFirst.mock.calls[0][0].where).toEqual({
      staffId: STAFF_ID,
      status: { in: ["pending", "confirmed"] },
      startTime: { lt: new Date("2026-07-20T06:45:00.000Z") },
      endTime: { gt: new Date("2026-07-20T06:00:00.000Z") },
      id: { not: BOOKING_ID },
    });
  });

  it("allows the overlap when the business has opted into double-booking", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );
    mockPrisma.business.findUnique.mockResolvedValue({ allowDoubleBooking: true });
    mockPrisma.booking.findFirst.mockResolvedValue({ id: "other-booking" });

    const { status } = await patch({ date: "2026-07-20", time: "08:00" });

    expect(status).toBe(200);
    // The flag short-circuits the query entirely, as it does on the client path.
    expect(mockPrisma.booking.findFirst).not.toHaveBeenCalled();
    expect(mockPrisma.booking.update).toHaveBeenCalledTimes(1);
  });

  it("asks about the booking's own business, not the caller's", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );

    await patch({ date: "2026-07-20", time: "08:00" });

    // Internal admins carry no businessId, so the flag has to be read from the
    // booking — which is why this endpoint cannot reuse the client path's biz().
    expect(mockPrisma.business.findUnique).toHaveBeenCalledWith({
      where: { id: "biz-1" },
      select: { allowDoubleBooking: true },
    });
  });

  it("leaves a pure field edit unchecked, so an overlapping booking stays editable", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );
    mockPrisma.booking.findFirst.mockResolvedValue({ id: "other-booking" });

    const { status } = await patch({ customerName: "Марија" });

    expect(status).toBe(200);
    expect(mockPrisma.booking.findFirst).not.toHaveBeenCalled();
  });

  it("does not check when the submitted window is the one already stored", async () => {
    // The edit form resubmits the current date and time on every save, so a
    // note change must not re-run the check and must never 409.
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T12:30:00.000Z")
    );
    mockPrisma.booking.findFirst.mockResolvedValue({ id: "other-booking" });

    const { status } = await patch({ date: "2026-07-15", time: "14:30", notes: "called ahead" });

    expect(status).toBe(200);
    expect(mockPrisma.booking.findFirst).not.toHaveBeenCalled();
  });

  it("checks and writes inside one transaction", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );

    await patch({ date: "2026-07-20", time: "08:00" });

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("does not text the customer about a move it refused", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );
    mockPrisma.booking.findFirst.mockResolvedValue({ id: "other-booking" });

    const { status } = await patch({ date: "2026-07-20", time: "08:00", sendSmsNotification: true });
    await flush();

    expect(status).toBe(409);
    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("skips the check on the cancellation branch — a cancelled slot occupies nothing", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );
    mockPrisma.booking.update.mockResolvedValue({ id: BOOKING_ID, status: "cancelled" });

    const { status } = await patch({ status: "cancelled" });

    expect(status).toBe(200);
    expect(mockPrisma.booking.findFirst).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// FEAT-30 — the customer is told their appointment moved.
//
// Before this, an internal admin could drag an appointment from 14:30 to 09:00
// and the only thing that would ever mention it was the 24-hour reminder —
// useless for a move made inside that window. The flag is the same opt-in
// `sendSmsNotification` the cancellation branch already honoured, so an admin
// who does not tick the box still moves the booking in silence.
// ─────────────────────────────────────────────────────────────────────────────

describe("PATCH /api/v1/internal/appointments/:id — reschedule SMS", () => {
  it("texts the customer the new Skopje date and time", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );

    await patch({ date: "2026-07-20", time: "08:00", sendSmsNotification: true });
    await flush();

    expect(sendSmsMock).toHaveBeenCalledTimes(1);
    const [to, template, vars] = sendSmsMock.mock.calls[0];
    expect(to).toBe("+38970123456");
    expect(template).toBe("BOOKING_RESCHEDULED");
    // The *new* window, rendered in Europe/Skopje — 06:00Z is 08:00 CEST.
    // Pinned to the zone, so these hold on any host.
    expect(vars).toEqual({
      serviceName: "Стрижење",
      date: "20 јули",
      time: "08:00",
      businessName: "Салон Мир",
    });
  });

  it("stays silent when the admin does not ask for an SMS", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );

    await patch({ date: "2026-07-20", time: "08:00" });
    await flush();

    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("stays silent for a pure field edit, flag or no flag", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );

    await patch({ customerName: "Марија", notes: "allergic to peroxide", sendSmsNotification: true });
    await flush();

    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("stays silent when the submitted window is the one already stored", async () => {
    // 14:30 Skopje on 15 July is 12:30Z — the instant this booking already has.
    // The edit form resubmits the current date and time with every save, so
    // without this guard every note change would text the customer.
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T12:30:00.000Z")
    );

    await patch({ date: "2026-07-15", time: "14:30", notes: "called ahead", sendSmsNotification: true });
    await flush();

    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("stays silent when the booking has no phone number", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      ...existingBooking("2026-07-15T09:00:00.000Z"),
      customerPhone: null,
    });

    const { status } = await patch({ date: "2026-07-20", time: "08:00", sendSmsNotification: true });
    await flush();

    // The reschedule itself still succeeds — the SMS is a courtesy, not a gate.
    expect(status).toBe(200);
    expect(sendSmsMock).not.toHaveBeenCalled();
  });

  it("does not text on the cancellation branch's behalf — that one has its own template", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      existingBooking("2026-07-15T09:00:00.000Z")
    );
    mockPrisma.booking.update.mockResolvedValue({ id: BOOKING_ID, status: "cancelled" });

    await patch({ status: "cancelled", sendSmsNotification: true });
    await flush();

    expect(sendSmsMock).toHaveBeenCalledTimes(1);
    expect(sendSmsMock.mock.calls[0][1]).toBe("BOOKING_CANCELLED_BY_BUSINESS");
  });
});
