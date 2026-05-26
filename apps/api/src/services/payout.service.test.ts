import { describe, it, expect, vi, beforeEach } from "vitest";

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.payout = { findMany: vi.fn(), create: vi.fn() };
  self.business = { findUnique: vi.fn() };
  self.payment = { aggregate: vi.fn() };
  self.subscription = { findUnique: vi.fn() };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));

import { listPayouts, createPayout, getDepositSummary } from "./payout.service";

beforeEach(() => {
  vi.clearAllMocks();
});

// Helper for Prisma Decimal-like values — Number(decimal) works on these.
function dec(n: number) {
  return { toNumber: () => n, toString: () => String(n), valueOf: () => n };
}

describe("listPayouts", () => {
  it("returns an empty array when no payouts exist", async () => {
    mockPrisma.payout.findMany.mockResolvedValue([]);
    expect(await listPayouts()).toEqual([]);
  });

  it("maps Prisma payout rows to DTOs with numeric Decimal columns", async () => {
    const created = new Date("2026-04-01T00:00:00Z");
    const periodFrom = new Date("2026-03-01T00:00:00Z");
    const periodTo = new Date("2026-03-31T00:00:00Z");

    mockPrisma.payout.findMany.mockResolvedValue([
      {
        id: "p1",
        business: { name: "Shop" },
        periodFrom,
        periodTo,
        depositsCollected: dec(1500),
        subscriptionFee: dec(500),
        amountSent: dec(1000),
        status: "completed",
        notes: "test",
        createdAt: created,
      },
    ]);

    const result = await listPayouts();
    expect(result).toEqual([
      {
        id: "p1",
        businessName: "Shop",
        periodFrom: periodFrom.toISOString(),
        periodTo: periodTo.toISOString(),
        depositsCollected: 1500,
        subscriptionFee: 500,
        amountSent: 1000,
        status: "completed",
        notes: "test",
        createdAt: created.toISOString(),
      },
    ]);
  });

  it("orders by createdAt descending", async () => {
    mockPrisma.payout.findMany.mockResolvedValue([]);
    await listPayouts();
    const arg = mockPrisma.payout.findMany.mock.calls[0][0];
    expect(arg.orderBy).toEqual({ createdAt: "desc" });
  });

  it("preserves a null notes field", async () => {
    mockPrisma.payout.findMany.mockResolvedValue([
      {
        id: "p1",
        business: { name: "X" },
        periodFrom: new Date(),
        periodTo: new Date(),
        depositsCollected: dec(0),
        subscriptionFee: dec(0),
        amountSent: dec(0),
        status: "pending",
        notes: null,
        createdAt: new Date(),
      },
    ]);

    const result = await listPayouts();
    expect(result[0].notes).toBeNull();
  });
});

describe("createPayout", () => {
  const VALID_INPUT = {
    businessId: "biz-1",
    periodFrom: "2026-03-01",
    periodTo: "2026-03-31",
    depositsCollected: 1500,
    subscriptionFee: 500,
    amountSent: 1000,
    notes: "first payout",
  };

  it("returns business_not_found when the business is missing", async () => {
    mockPrisma.business.findUnique.mockResolvedValue(null);
    const r = await createPayout(VALID_INPUT);
    expect(r.kind).toBe("business_not_found");
    expect(mockPrisma.payout.create).not.toHaveBeenCalled();
  });

  it("creates the payout with status=pending by default", async () => {
    mockPrisma.business.findUnique.mockResolvedValue({ id: "biz-1", name: "Shop" });
    mockPrisma.payout.create.mockResolvedValue({
      id: "p1",
      periodFrom: new Date(VALID_INPUT.periodFrom),
      periodTo: new Date(VALID_INPUT.periodTo),
      depositsCollected: dec(1500),
      subscriptionFee: dec(500),
      amountSent: dec(1000),
      status: "pending",
      notes: "first payout",
      createdAt: new Date(),
    });

    await createPayout(VALID_INPUT);

    expect(mockPrisma.payout.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "pending" }),
      }),
    );
  });

  it("returns ok with the formatted DTO", async () => {
    const now = new Date("2026-04-01T10:00:00Z");
    mockPrisma.business.findUnique.mockResolvedValue({ id: "biz-1", name: "Shop" });
    mockPrisma.payout.create.mockResolvedValue({
      id: "p1",
      periodFrom: new Date(VALID_INPUT.periodFrom),
      periodTo: new Date(VALID_INPUT.periodTo),
      depositsCollected: dec(1500),
      subscriptionFee: dec(500),
      amountSent: dec(1000),
      status: "pending",
      notes: "first payout",
      createdAt: now,
    });

    const r = await createPayout(VALID_INPUT);
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") {
      expect(r.payout.businessName).toBe("Shop");
      expect(r.payout.depositsCollected).toBe(1500);
      expect(r.payout.createdAt).toBe(now.toISOString());
    }
  });

  it("coerces null notes through unchanged", async () => {
    mockPrisma.business.findUnique.mockResolvedValue({ id: "biz-1", name: "Shop" });
    mockPrisma.payout.create.mockResolvedValue({
      id: "p1",
      periodFrom: new Date(),
      periodTo: new Date(),
      depositsCollected: dec(0),
      subscriptionFee: dec(0),
      amountSent: dec(0),
      status: "pending",
      notes: null,
      createdAt: new Date(),
    });

    await createPayout({ ...VALID_INPUT, notes: null });

    expect(mockPrisma.payout.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ notes: null }),
      }),
    );
  });
});

describe("getDepositSummary", () => {
  it("returns the aggregated deposits as a number, not a Decimal", async () => {
    mockPrisma.payment.aggregate.mockResolvedValue({ _sum: { amount: dec(2500) } });
    mockPrisma.subscription.findUnique.mockResolvedValue(null);

    const r = await getDepositSummary("biz-1", new Date("2026-03-01"), new Date("2026-03-31"));
    expect(r.depositsCollected).toBe(2500);
  });

  it("returns 0 when no deposits were collected (aggregate returns null sum)", async () => {
    mockPrisma.payment.aggregate.mockResolvedValue({ _sum: { amount: null } });
    mockPrisma.subscription.findUnique.mockResolvedValue(null);

    const r = await getDepositSummary("biz-1", new Date("2026-03-01"), new Date("2026-03-31"));
    expect(r.depositsCollected).toBe(0);
  });

  it("expands the toDate to end of day so the upper-bound is inclusive", async () => {
    mockPrisma.payment.aggregate.mockResolvedValue({ _sum: { amount: null } });
    mockPrisma.subscription.findUnique.mockResolvedValue(null);

    const to = new Date("2026-03-31T00:00:00Z");
    await getDepositSummary("biz-1", new Date("2026-03-01"), to);

    const aggCall = mockPrisma.payment.aggregate.mock.calls[0][0];
    const usedTo = aggCall.where.createdAt.lte;
    expect(usedTo.getHours()).toBe(23);
    expect(usedTo.getMinutes()).toBe(59);
    expect(usedTo.getSeconds()).toBe(59);
  });

  it("does not mutate the caller's to date", async () => {
    mockPrisma.payment.aggregate.mockResolvedValue({ _sum: { amount: null } });
    mockPrisma.subscription.findUnique.mockResolvedValue(null);

    const to = new Date("2026-03-31T00:00:00Z");
    const before = to.toISOString();
    await getDepositSummary("biz-1", new Date("2026-03-01"), to);
    expect(to.toISOString()).toBe(before);
  });

  it("includes subscription details when a subscription exists", async () => {
    mockPrisma.payment.aggregate.mockResolvedValue({ _sum: { amount: dec(0) } });
    mockPrisma.subscription.findUnique.mockResolvedValue({
      monthlyFee: dec(1200),
      plan: "Pro",
      status: "active",
    });

    const r = await getDepositSummary("biz-1", new Date("2026-03-01"), new Date("2026-03-31"));
    expect(r.subscriptionMonthlyFee).toBe(1200);
    expect(r.subscriptionPlan).toBe("Pro");
    expect(r.subscriptionStatus).toBe("active");
  });

  it("returns null subscription fields when no subscription exists", async () => {
    mockPrisma.payment.aggregate.mockResolvedValue({ _sum: { amount: dec(0) } });
    mockPrisma.subscription.findUnique.mockResolvedValue(null);

    const r = await getDepositSummary("biz-1", new Date("2026-03-01"), new Date("2026-03-31"));
    expect(r.subscriptionMonthlyFee).toBeNull();
    expect(r.subscriptionPlan).toBeNull();
    expect(r.subscriptionStatus).toBeNull();
  });

  it("filters payments by businessId via the booking relation", async () => {
    mockPrisma.payment.aggregate.mockResolvedValue({ _sum: { amount: null } });
    mockPrisma.subscription.findUnique.mockResolvedValue(null);

    await getDepositSummary("biz-42", new Date("2026-03-01"), new Date("2026-03-31"));

    const aggCall = mockPrisma.payment.aggregate.mock.calls[0][0];
    expect(aggCall.where.booking).toEqual({ businessId: "biz-42" });
    expect(aggCall.where.type).toBe("deposit");
    expect(aggCall.where.status).toBe("completed");
  });
});
