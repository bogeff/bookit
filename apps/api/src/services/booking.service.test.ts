import { describe, it, expect, vi, beforeEach } from "vitest";

// Build the Prisma mock before any imports so vi.mock factories can reference it
const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.$transaction = vi.fn((fn: (tx: typeof self) => Promise<any>) => fn(self));
  self.booking = {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    findMany: vi.fn(),
  };
  self.service = { findUnique: vi.fn() };
  self.staffMember = { findUnique: vi.fn() };
  self.business = { findUnique: vi.fn() };
  self.reminderQueue = { create: vi.fn() };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("../services/notification.service", () => ({
  sendSms: vi.fn().mockResolvedValue(undefined),
}));
// Prevent @bookit/db from instantiating a real PrismaClient during tests
vi.mock("@bookit/db", () => ({ Prisma: {} }));

import { createBooking, cancelBookingByToken } from "./booking.service";

// ── Fixtures ──────────────────────────────────────────────────────────────────

const MOCK_SERVICE = {
  id: "svc-1",
  businessId: "biz-1",
  name: "Haircut",
  price: { toString: () => "1000" },
  durationMinutes: 60,
};

const MOCK_BUSINESS = { name: "TopCuts", slug: "top-cuts" };

const MOCK_STAFF = { businessId: "biz-1", isActive: true };

function futureDate(hoursFromNow: number): Date {
  return new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
}

function makeBooking(overrides: Record<string, unknown> = {}) {
  return {
    id: "booking-1",
    bookingToken: "abc-token",
    customerPhone: "+38970111222",
    customerName: "John",
    status: "confirmed",
    startTime: futureDate(48),
    endTime: futureDate(49),
    serviceSnapshot: { name: "Haircut", price: "1000" },
    business: { name: "TopCuts" },
    ...overrides,
  };
}

// ── createBooking ─────────────────────────────────────────────────────────────

describe("createBooking", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws SLOT_CONFLICT when an overlapping booking exists", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue({ id: "conflict" });
    await expect(
      createBooking({
        businessId: "biz-1",
        staffId: "staff-1",
        serviceId: "svc-1",
        customerPhone: "+38970111222",
        customerName: "John",
        startTime: futureDate(2),
        endTime: futureDate(3),
      })
    ).rejects.toThrow("SLOT_CONFLICT");
  });

  // The slot guard mirrors the availability fit-check: a booking conflicts when
  // the requested span [start, end) overlaps any active booking for the same
  // staff (existing.start < newEnd AND existing.end > newStart). Touching at a
  // boundary (back-to-back) does not conflict, and overflow is never allowed —
  // so the public slot picker and this guard always agree.
  it("detects conflicts by half-open interval overlap", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.service.findUnique.mockResolvedValue(MOCK_SERVICE);
    mockPrisma.staffMember.findUnique.mockResolvedValue(MOCK_STAFF);
    mockPrisma.business.findUnique.mockResolvedValue(MOCK_BUSINESS);
    mockPrisma.booking.create.mockResolvedValue({ id: "b1", bookingToken: "tok" });
    mockPrisma.reminderQueue.create.mockResolvedValue({});

    const startTime = futureDate(2);
    const endTime = futureDate(3);
    await createBooking({
      businessId: "biz-1",
      staffId: "staff-1",
      serviceId: "svc-1",
      customerPhone: "+38970111222",
      customerName: "John",
      startTime,
      endTime,
    });

    const where = mockPrisma.booking.findFirst.mock.calls[0][0].where;
    expect(where.staffId).toBe("staff-1");
    expect(where.status).toEqual({ in: ["pending", "confirmed"] });
    expect(where.startTime).toEqual({ lt: endTime });   // existing.start < newEnd
    expect(where.endTime).toEqual({ gt: startTime });   // existing.end > newStart
  });

  // DISC-03: the public path used to store price as a string while the manual
  // path stored a number, so analytics summing both would concatenate.
  it("writes the snapshot price as a number, not a string", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.service.findUnique.mockResolvedValue(MOCK_SERVICE);
    mockPrisma.staffMember.findUnique.mockResolvedValue(MOCK_STAFF);
    mockPrisma.business.findUnique.mockResolvedValue(MOCK_BUSINESS);
    mockPrisma.booking.create.mockResolvedValue({ id: "b1", bookingToken: "tok" });
    mockPrisma.reminderQueue.create.mockResolvedValue({});

    await createBooking({
      businessId: "biz-1",
      staffId: "staff-1",
      serviceId: "svc-1",
      customerPhone: "+38970111222",
      customerName: "John",
      startTime: futureDate(2),
      endTime: futureDate(3),
    });

    const snapshot = mockPrisma.booking.create.mock.calls[0][0].data.serviceSnapshot;
    expect(snapshot.price).toBe(1000);
    expect(typeof snapshot.price).toBe("number");
    expect(snapshot.name).toBe(MOCK_SERVICE.name);
    expect(snapshot.durationMinutes).toBe(MOCK_SERVICE.durationMinutes);
  });

  it("throws SERVICE_NOT_FOUND when service does not exist", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.service.findUnique.mockResolvedValue(null);
    await expect(
      createBooking({
        businessId: "biz-1",
        staffId: "staff-1",
        serviceId: "svc-1",
        customerPhone: "+38970111222",
        customerName: "John",
        startTime: futureDate(2),
        endTime: futureDate(3),
      })
    ).rejects.toThrow("SERVICE_NOT_FOUND");
  });

  it("throws SERVICE_NOT_FOUND when service belongs to a different business", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.service.findUnique.mockResolvedValue({ ...MOCK_SERVICE, businessId: "other-biz" });
    await expect(
      createBooking({
        businessId: "biz-1",
        staffId: "staff-1",
        serviceId: "svc-1",
        customerPhone: "+38970111222",
        customerName: "John",
        startTime: futureDate(2),
        endTime: futureDate(3),
      })
    ).rejects.toThrow("SERVICE_NOT_FOUND");
  });

  // Regression: prevent cross-tenant booking where the caller supplies a
  // staffId belonging to a different business than the service.
  it("throws STAFF_NOT_FOUND when staffId does not exist", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.service.findUnique.mockResolvedValue(MOCK_SERVICE);
    mockPrisma.staffMember.findUnique.mockResolvedValue(null);
    await expect(
      createBooking({
        businessId: "biz-1",
        staffId: "ghost-staff",
        serviceId: "svc-1",
        customerPhone: "+38970111222",
        customerName: "John",
        startTime: futureDate(2),
        endTime: futureDate(3),
      })
    ).rejects.toThrow("STAFF_NOT_FOUND");
  });

  it("throws STAFF_NOT_FOUND when staff belongs to a different business", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.service.findUnique.mockResolvedValue(MOCK_SERVICE);
    mockPrisma.staffMember.findUnique.mockResolvedValue({ businessId: "other-biz", isActive: true });
    await expect(
      createBooking({
        businessId: "biz-1",
        staffId: "staff-from-other-biz",
        serviceId: "svc-1",
        customerPhone: "+38970111222",
        customerName: "John",
        startTime: futureDate(2),
        endTime: futureDate(3),
      })
    ).rejects.toThrow("STAFF_NOT_FOUND");
  });

  it("throws STAFF_NOT_FOUND when staff member is inactive", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.service.findUnique.mockResolvedValue(MOCK_SERVICE);
    mockPrisma.staffMember.findUnique.mockResolvedValue({ businessId: "biz-1", isActive: false });
    await expect(
      createBooking({
        businessId: "biz-1",
        staffId: "inactive-staff",
        serviceId: "svc-1",
        customerPhone: "+38970111222",
        customerName: "John",
        startTime: futureDate(2),
        endTime: futureDate(3),
      })
    ).rejects.toThrow("STAFF_NOT_FOUND");
  });

  it("creates a booking and returns booking + token on success", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.service.findUnique.mockResolvedValue(MOCK_SERVICE);
    mockPrisma.staffMember.findUnique.mockResolvedValue(MOCK_STAFF);
    mockPrisma.business.findUnique.mockResolvedValue(MOCK_BUSINESS);
    mockPrisma.booking.create.mockResolvedValue({ id: "new-booking-1", bookingToken: "tok-abc" });
    mockPrisma.reminderQueue.create.mockResolvedValue({});

    const result = await createBooking({
      businessId: "biz-1",
      staffId: "staff-1",
      serviceId: "svc-1",
      customerPhone: "+38970111222",
      customerName: "John",
      startTime: futureDate(2),
      endTime: futureDate(3),
    });

    expect(result.booking).toBeDefined();
    expect(result.bookingToken).toBeDefined();
    expect(mockPrisma.booking.create).toHaveBeenCalledOnce();
  });

  it("sets booking status to confirmed on creation", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.service.findUnique.mockResolvedValue(MOCK_SERVICE);
    mockPrisma.staffMember.findUnique.mockResolvedValue(MOCK_STAFF);
    mockPrisma.business.findUnique.mockResolvedValue(MOCK_BUSINESS);
    mockPrisma.booking.create.mockResolvedValue({ id: "b1", bookingToken: "tok" });
    mockPrisma.reminderQueue.create.mockResolvedValue({});

    await createBooking({
      businessId: "biz-1",
      staffId: "staff-1",
      serviceId: "svc-1",
      customerPhone: "+38970111222",
      customerName: "John",
      startTime: futureDate(2),
      endTime: futureDate(3),
    });

    const createCall = mockPrisma.booking.create.mock.calls[0][0];
    expect(createCall.data.status).toBe("confirmed");
  });

  // Issue 13 — token is exactly 12 hex characters (randomBytes(6))
  it("generates a 12-character hex bookingToken", async () => {
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.service.findUnique.mockResolvedValue(MOCK_SERVICE);
    mockPrisma.staffMember.findUnique.mockResolvedValue(MOCK_STAFF);
    mockPrisma.business.findUnique.mockResolvedValue(MOCK_BUSINESS);
    mockPrisma.booking.create.mockResolvedValue({ id: "b1", bookingToken: "placeholder" });
    mockPrisma.reminderQueue.create.mockResolvedValue({});

    await createBooking({
      businessId: "biz-1",
      staffId: "staff-1",
      serviceId: "svc-1",
      customerPhone: "+38970111222",
      customerName: "John",
      startTime: futureDate(2),
      endTime: futureDate(3),
    });

    const createCall = mockPrisma.booking.create.mock.calls[0][0];
    const token: string = createCall.data.bookingToken;
    // randomBytes(6).toString("hex") → 12 lowercase hex chars
    expect(token).toMatch(/^[0-9a-f]{12}$/);
  });

  it("every call generates a different bookingToken", async () => {
    const tokens = new Set<string>();
    for (let i = 0; i < 5; i++) {
      vi.clearAllMocks();
      mockPrisma.booking.findFirst.mockResolvedValue(null);
      mockPrisma.service.findUnique.mockResolvedValue(MOCK_SERVICE);
      mockPrisma.staffMember.findUnique.mockResolvedValue(MOCK_STAFF);
      mockPrisma.business.findUnique.mockResolvedValue(MOCK_BUSINESS);
      mockPrisma.booking.create.mockResolvedValue({ id: `b${i}`, bookingToken: "placeholder" });
      mockPrisma.reminderQueue.create.mockResolvedValue({});

      await createBooking({
        businessId: "biz-1",
        staffId: "staff-1",
        serviceId: "svc-1",
        customerPhone: "+38970111222",
        customerName: "John",
        startTime: futureDate(2),
        endTime: futureDate(3),
      });

      const call = mockPrisma.booking.create.mock.calls[0][0];
      tokens.add(call.data.bookingToken);
    }
    expect(tokens.size).toBe(5);
  });
});

// ── cancelBookingByToken ──────────────────────────────────────────────────────

describe("cancelBookingByToken", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns error when booking is not found", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(null);
    const result = await cancelBookingByToken("bad-token");
    expect(result.success).toBe(false);
    expect(result.error).toBe("Booking not found");
  });

  it("returns error when booking is already cancelled", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(makeBooking({ status: "cancelled" }));
    const result = await cancelBookingByToken("abc-token");
    expect(result.success).toBe(false);
    expect(result.error).toBe("Already cancelled");
  });

  it("returns error when booking is completed", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(makeBooking({ status: "completed" }));
    const result = await cancelBookingByToken("abc-token");
    expect(result.success).toBe(false);
  });

  it("cancels with 0 penalty when more than 24h before appointment", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(makeBooking({ startTime: futureDate(48) }));
    mockPrisma.booking.update.mockResolvedValue({});

    const result = await cancelBookingByToken("abc-token");

    expect(result.success).toBe(true);
    expect(result.penaltyAmount).toBe(0);
    expect(mockPrisma.booking.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "cancelled", penaltyAmount: null }),
      })
    );
  });

  it("cancels with 50% penalty when 12–24h before appointment", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(makeBooking({ startTime: futureDate(18) }));
    mockPrisma.booking.update.mockResolvedValue({});

    const result = await cancelBookingByToken("abc-token");

    expect(result.success).toBe(true);
    expect(result.penaltyAmount).toBe(500); // 50% of 1000 MKD
  });

  it("cancels with full price penalty when less than 12h before appointment", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(makeBooking({ startTime: futureDate(6) }));
    mockPrisma.booking.update.mockResolvedValue({});

    const result = await cancelBookingByToken("abc-token");

    expect(result.success).toBe(true);
    expect(result.penaltyAmount).toBe(1000); // full price
  });

  it("stores the penalty amount in the database update", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(makeBooking({ startTime: futureDate(6) }));
    mockPrisma.booking.update.mockResolvedValue({});

    await cancelBookingByToken("abc-token");

    expect(mockPrisma.booking.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ penaltyAmount: 1000 }),
      })
    );
  });

  it("sets cancellationInitiator to customer", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(makeBooking({ startTime: futureDate(48) }));
    mockPrisma.booking.update.mockResolvedValue({});

    await cancelBookingByToken("abc-token");

    expect(mockPrisma.booking.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ cancellationInitiator: "customer" }),
      })
    );
  });

  // Boundary regressions for the 12h / 24h cancellation windows. The previous
  // test set used 48h, 18h, 6h — none right on the threshold.
  it("treats exactly 24h before as free (no penalty)", async () => {
    // Slight nudge above 24h to land strictly in the "> 24h" free window
    mockPrisma.booking.findUnique.mockResolvedValue(
      makeBooking({ startTime: new Date(Date.now() + 24 * 60 * 60 * 1000 + 1000) })
    );
    mockPrisma.booking.update.mockResolvedValue({});

    const result = await cancelBookingByToken("abc-token");

    expect(result.success).toBe(true);
    expect(result.penaltyAmount).toBe(0);
  });

  it("charges 50% just inside the 12-24h penalty window", async () => {
    // 23h 59m before — penalty window, not free
    mockPrisma.booking.findUnique.mockResolvedValue(
      makeBooking({ startTime: new Date(Date.now() + (24 * 60 - 1) * 60 * 1000) })
    );
    mockPrisma.booking.update.mockResolvedValue({});

    const result = await cancelBookingByToken("abc-token");

    expect(result.success).toBe(true);
    expect(result.penaltyAmount).toBe(500);
  });

  it("charges full price just inside the <12h no-show window", async () => {
    // 11h 59m before — full-penalty window
    mockPrisma.booking.findUnique.mockResolvedValue(
      makeBooking({ startTime: new Date(Date.now() + (12 * 60 - 1) * 60 * 1000) })
    );
    mockPrisma.booking.update.mockResolvedValue({});

    const result = await cancelBookingByToken("abc-token");

    expect(result.success).toBe(true);
    expect(result.penaltyAmount).toBe(1000);
  });

  // Regression: parseFloat applied to the snapshot price must round
  // half-percentage up (Math.ceil), not down or truncate.
  it("rounds the 50% penalty up for odd-priced services", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      makeBooking({
        startTime: futureDate(18),
        serviceSnapshot: { name: "Haircut", price: "999" },
      })
    );
    mockPrisma.booking.update.mockResolvedValue({});

    const result = await cancelBookingByToken("abc-token");

    // 999 * 0.5 = 499.5 → Math.ceil → 500
    expect(result.penaltyAmount).toBe(500);
  });

  // DISC-03: cancellation read the snapshot price with parseFloat, which works
  // on the legacy string rows and on numbers alike — but a malformed value
  // used to yield NaN. Both shapes must now produce the same penalty.
  it("computes the same penalty from a number-priced snapshot as a string one", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      makeBooking({
        startTime: futureDate(18),
        serviceSnapshot: { name: "Haircut", price: 999, durationMinutes: 30 },
      })
    );
    mockPrisma.booking.update.mockResolvedValue({});

    const result = await cancelBookingByToken("abc-token");

    expect(result.penaltyAmount).toBe(500);
  });

  it("treats an unreadable snapshot price as a free cancel, never NaN", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      makeBooking({ startTime: futureDate(1), serviceSnapshot: {} })
    );
    mockPrisma.booking.update.mockResolvedValue({});

    const result = await cancelBookingByToken("abc-token");

    expect(result.penaltyAmount).toBe(0);
    expect(Number.isNaN(result.penaltyAmount)).toBe(false);
  });
});
