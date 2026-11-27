import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import type { Server } from "http";
import type { AddressInfo } from "net";

// ─────────────────────────────────────────────────────────────────────────────
// HTTP integration tests for FIX-33 — the E.164 invariant on
// `bookings.customer_phone`, across every write path that was missing it.
//
// [[CLAUDE]] §4 states "phones are E.164, normalised before storage", and the
// schema comment on the column repeats it. Both were false. `normalizePhone()`
// was applied on only the two public booking paths; the staff manual add, the
// client reschedule and the internal reschedule all wrote the raw request body,
// and the manual-add validator was `z.string().min(1)` — any non-empty string.
// So `070123456` and `+38970123456` were stored as two different customers, and
// the internal booking search (a `contains` scan) could not reliably find
// either.
//
// These assert on what reaches Prisma, not on the response, because the stored
// value is the whole point. The unit tests for the schema itself live in
// `lib/booking-validation.test.ts`.
//
// Only Prisma and the SMS transport are mocked, so auth, the role checks and
// tenantGuard all run for real.
// ─────────────────────────────────────────────────────────────────────────────

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.$transaction = vi.fn((fn: any) => (typeof fn === "function" ? fn(self) : Promise.all(fn)));
  self.booking = { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() };
  self.business = { findUnique: vi.fn() };
  self.service = { findFirst: vi.fn() };
  self.staffMember = { findFirst: vi.fn() };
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
  createNotification: vi.fn(),
  checkAndNotifyOnboardingComplete: vi.fn().mockResolvedValue(undefined),
}));

import { createApp } from "../app";
import { signAccessToken } from "../lib/jwt";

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
const SERVICE_ID = "44444444-4444-4444-4444-444444444444";
const STAFF_ID = "22222222-2222-2222-2222-222222222222";
const BOOKING_ID = "11111111-1111-1111-1111-111111111111";

const OWNER = { sub: "owner-1", role: "clientAdmin" as const, businessId: BUSINESS_ID };
const ADMIN = { sub: "admin-1", role: "internalAdmin" as const };

// The number one customer might spell five different ways. Every accepted
// spelling must reach Prisma as CANONICAL.
const CANONICAL = "+38970123456";

function existingBooking() {
  const startTime = new Date("2026-07-15T12:30:00.000Z");
  return {
    id: BOOKING_ID,
    businessId: BUSINESS_ID,
    staffId: STAFF_ID,
    serviceId: SERVICE_ID,
    startTime,
    endTime: new Date(startTime.getTime() + 45 * 60_000),
    customerName: "Ана",
    customerPhone: CANONICAL,
    status: "confirmed",
    serviceSnapshot: { name: "Стрижење", price: 500, durationMinutes: 45 },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.auditLog.create.mockResolvedValue({});
  mockPrisma.service.findFirst.mockResolvedValue({
    id: SERVICE_ID,
    businessId: BUSINESS_ID,
    name: "Стрижење",
    price: 500,
    durationMinutes: 45,
    isActive: true,
  });
  mockPrisma.staffMember.findFirst.mockResolvedValue({ id: STAFF_ID, businessId: BUSINESS_ID, isActive: true });
  mockPrisma.business.findUnique.mockResolvedValue({ allowDoubleBooking: false, name: "Салон Мир" });
  // The lookup asks for one id; the overlap probe passes `id: { not: … }`.
  // Nothing conflicts unless a test says so.
  mockPrisma.booking.findFirst.mockImplementation(({ where }: any) =>
    Promise.resolve(typeof where.id === "string" ? existingBooking() : null)
  );
  mockPrisma.booking.findUnique.mockResolvedValue({
    ...existingBooking(),
    business: { name: "Салон Мир" },
    service: { name: "Стрижење" },
  });
  mockPrisma.booking.create.mockImplementation(({ data }: any) => Promise.resolve({ id: BOOKING_ID, ...data }));
  mockPrisma.booking.update.mockImplementation(({ data }: any) => Promise.resolve({ id: BOOKING_ID, ...data }));
});

async function request(path: string, method: string, body: unknown, as: object) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${signAccessToken(as as never)}`,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { success?: boolean; error?: { code: string } };
  return { status: res.status, json };
}

const manualAdd = (body: object) =>
  request("/api/v1/client/appointments", "POST", body, OWNER);
const clientPatch = (body: object) =>
  request(`/api/v1/client/appointments/${BOOKING_ID}`, "PATCH", body, OWNER);
const internalPatch = (body: object) =>
  request(`/api/v1/internal/appointments/${BOOKING_ID}`, "PATCH", body, ADMIN);

const validAdd = {
  customerName: "Ана",
  serviceId: SERVICE_ID,
  staffId: STAFF_ID,
  date: "2026-07-20",
  time: "10:00",
};

// ── Write path 3: staff manual add ──────────────────────────────────────────
//
// `client.routes.ts` → POST /client/appointments. Validator was
// `customerPhone: z.string().min(1)`.

describe("POST /api/v1/client/appointments — manual add", () => {
  it("stores the local 07 form as E.164", async () => {
    const { status } = await manualAdd({ ...validAdd, customerPhone: "070123456" });

    expect(status).toBe(201);
    expect(mockPrisma.booking.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.booking.create.mock.calls[0][0].data.customerPhone).toBe(CANONICAL);
  });

  it.each([
    ["+38970123456", "already canonical"],
    ["38970123456", "bare country code"],
    ["070 123 456", "spaced"],
    ["070-123-456", "dashed"],
  ])("stores %s (%s) as the same canonical value", async (input) => {
    const { status } = await manualAdd({ ...validAdd, customerPhone: input });

    expect(status).toBe(201);
    expect(mockPrisma.booking.create.mock.calls[0][0].data.customerPhone).toBe(CANONICAL);
  });

  it("rejects free text instead of storing it raw", async () => {
    const { status, json } = await manualAdd({ ...validAdd, customerPhone: "ask reception" });

    expect(status).toBe(400);
    expect(json.error?.code).toBe("VALIDATION_ERROR");
    expect(mockPrisma.booking.create).not.toHaveBeenCalled();
  });

  it("rejects a foreign number rather than relabelling it +389", async () => {
    const { status } = await manualAdd({ ...validAdd, customerPhone: "+447123456789" });

    expect(status).toBe(400);
    expect(mockPrisma.booking.create).not.toHaveBeenCalled();
  });

  it("still accepts a landline — nothing texts a manual booking unasked", async () => {
    const { status } = await manualAdd({ ...validAdd, customerPhone: "023109100" });

    expect(status).toBe(201);
    expect(mockPrisma.booking.create.mock.calls[0][0].data.customerPhone).toBe("+38923109100");
  });
});

// ── Write path 4: client reschedule ─────────────────────────────────────────

describe("PATCH /api/v1/client/appointments/:id", () => {
  it("stores an edited phone as E.164", async () => {
    const { status } = await clientPatch({ customerPhone: "070123456" });

    expect(status).toBe(200);
    expect(mockPrisma.booking.update).toHaveBeenCalledTimes(1);
    expect(mockPrisma.booking.update.mock.calls[0][0].data.customerPhone).toBe(CANONICAL);
  });

  it("rejects free text", async () => {
    const { status, json } = await clientPatch({ customerPhone: "0701" });

    expect(status).toBe(400);
    expect(json.error?.code).toBe("VALIDATION_ERROR");
    expect(mockPrisma.booking.update).not.toHaveBeenCalled();
  });

  it("leaves the stored phone untouched when the field is omitted", async () => {
    // The field is optional, and the edit form does not always send it. An
    // absent phone must not become `undefined` in the update payload.
    const { status } = await clientPatch({ notes: "вратен пациент" });

    expect(status).toBe(200);
    expect(mockPrisma.booking.update.mock.calls[0][0].data).not.toHaveProperty("customerPhone");
  });
});

// ── Write path 5: internal reschedule ───────────────────────────────────────
//
// This handler validated nothing at all — it read seven fields off `req.body`
// behind a type assertion. → FIX-33 and IMP-35.

describe("PATCH /api/v1/internal/appointments/:id", () => {
  it("stores an edited phone as E.164", async () => {
    const { status } = await internalPatch({ customerPhone: "070123456" });

    expect(status).toBe(200);
    expect(mockPrisma.booking.update).toHaveBeenCalledTimes(1);
    expect(mockPrisma.booking.update.mock.calls[0][0].data.customerPhone).toBe(CANONICAL);
  });

  it("rejects free text where it previously accepted any string", async () => {
    const { status, json } = await internalPatch({ customerPhone: "ask reception" });

    expect(status).toBe(400);
    expect(json.error?.code).toBe("VALIDATION_ERROR");
    expect(mockPrisma.booking.update).not.toHaveBeenCalled();
  });

  it("leaves the stored phone untouched when the field is omitted", async () => {
    const { status } = await internalPatch({ notes: "препишано" });

    expect(status).toBe(200);
    expect(mockPrisma.booking.update.mock.calls[0][0].data).not.toHaveProperty("customerPhone");
  });

  // The schema that FIX-33 needed also closes IMP-35, and this is the other
  // thing it buys: a malformed date used to reach mkLocalToUtc() and become an
  // Invalid Date written straight to the column.
  it("rejects a malformed date instead of storing an Invalid Date", async () => {
    const { status, json } = await internalPatch({ date: "20-07-2026" });

    expect(status).toBe(400);
    expect(json.error?.code).toBe("VALIDATION_ERROR");
    expect(mockPrisma.booking.update).not.toHaveBeenCalled();
  });

  it("still accepts a well-formed reschedule", async () => {
    // Guards against the new schema over-tightening: the FIX-22 path must
    // still work.
    const { status } = await internalPatch({ date: "2026-07-20", time: "08:00" });

    expect(status).toBe(200);
    expect(mockPrisma.booking.update).toHaveBeenCalledTimes(1);
  });

  // `status` is deliberately left a plain string rather than the literal its
  // client twin uses, because this handler special-cases "cancelled" and
  // ignores anything else. Narrowing it would start refusing bodies the
  // internal edit modal already sends.
  it("still ignores a non-cancelled status rather than refusing it", async () => {
    const { status } = await internalPatch({ status: "confirmed", notes: "ok" });

    expect(status).toBe(200);
  });
});
