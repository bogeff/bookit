import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import type { Server } from "http";
import type { AddressInfo } from "net";

// ─────────────────────────────────────────────────────────────────────────────
// HTTP integration tests for the two plan-assignment endpoints:
//   PUT /api/v1/internal/registrations/:id/subscription   (internal operator)
//   PUT /api/v1/client/subscription                       (business owner)
//
// Both took `subscriptionModelId: z.string().uuid()`, and the three plans the
// seed creates carry ids that only *look* like UUIDs —
// `p1000000-0000-4000-8000-000000000001`, where `p` is not a hex digit. So zod
// refused the id of every plan a seeded database actually holds and both
// endpoints answered 400 VALIDATION_ERROR before the handler ran: nobody,
// operator or owner, could assign a plan at all. → FIX-40
//
// SEEDED_PLAN_ID below is the real seeded value, copied from
// packages/db/prisma/seed.ts. Do not "tidy" it into a valid UUID — the whole
// point of these tests is that this exact shape is accepted.
// ─────────────────────────────────────────────────────────────────────────────

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.$transaction = vi.fn((fn: any) => fn(self));
  self.business = { findUnique: vi.fn() };
  self.subscriptionModel = { findUnique: vi.fn() };
  self.subscription = { upsert: vi.fn(), findUnique: vi.fn(), update: vi.fn() };
  self.auditLog = { create: vi.fn().mockResolvedValue({}) };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));
vi.mock("../services/notification.service", () => ({ sendSms: vi.fn().mockResolvedValue(true) }));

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

const BUSINESS_ID = "33333333-3333-4333-8333-333333333333";
const SEEDED_PLAN_ID = "p1000000-0000-4000-8000-000000000001";

const ADMIN_TOKEN = () => signAccessToken({ sub: "admin-1", role: "internalAdmin" });
const OWNER_TOKEN = () =>
  signAccessToken({ sub: "owner-1", role: "clientAdmin", businessId: BUSINESS_ID });

function plan(id = SEEDED_PLAN_ID) {
  return { id, name: "Basic", monthlyPrice: 1490, trialDays: 14 };
}

function put(path: string, token: string, body: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.auditLog.create.mockResolvedValue({});
});

describe("PUT /internal/registrations/:id/subscription", () => {
  const path = `/api/v1/internal/registrations/${BUSINESS_ID}/subscription`;

  it("assigns a plan whose seeded id is not a valid UUID", async () => {
    mockPrisma.business.findUnique.mockResolvedValue({ id: BUSINESS_ID });
    mockPrisma.subscriptionModel.findUnique.mockResolvedValue(plan());
    mockPrisma.subscription.upsert.mockResolvedValue({
      businessId: BUSINESS_ID,
      subscriptionModelId: SEEDED_PLAN_ID,
      plan: "Basic",
    });

    const res = await put(path, ADMIN_TOKEN(), { subscriptionModelId: SEEDED_PLAN_ID });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    // The id reached Prisma unchanged rather than being rejected by zod.
    expect(mockPrisma.subscriptionModel.findUnique).toHaveBeenCalledWith({
      where: { id: SEEDED_PLAN_ID },
    });
    expect(mockPrisma.subscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { businessId: BUSINESS_ID },
        update: expect.objectContaining({ subscriptionModelId: SEEDED_PLAN_ID }),
      })
    );
  });

  it("still 404s when the plan does not exist", async () => {
    mockPrisma.business.findUnique.mockResolvedValue({ id: BUSINESS_ID });
    mockPrisma.subscriptionModel.findUnique.mockResolvedValue(null);

    const res = await put(path, ADMIN_TOKEN(), { subscriptionModelId: "no-such-plan" });
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error.code).toBe("NOT_FOUND");
    expect(json.error.message).toBe("Plan not found");
    expect(mockPrisma.subscription.upsert).not.toHaveBeenCalled();
  });

  it("rejects a missing, empty or oversized id without touching the database", async () => {
    for (const body of [{}, { subscriptionModelId: "" }, { subscriptionModelId: "x".repeat(65) }]) {
      const res = await put(path, ADMIN_TOKEN(), body);
      const json = await res.json();
      expect(res.status).toBe(400);
      expect(json.error.code).toBe("VALIDATION_ERROR");
    }
    expect(mockPrisma.subscriptionModel.findUnique).not.toHaveBeenCalled();
  });
});

describe("PUT /client/subscription", () => {
  const path = "/api/v1/client/subscription";

  it("changes to a plan whose seeded id is not a valid UUID", async () => {
    mockPrisma.subscriptionModel.findUnique.mockResolvedValue(plan());
    mockPrisma.subscription.findUnique.mockResolvedValue({
      businessId: BUSINESS_ID,
      status: "active",
    });
    mockPrisma.subscription.update.mockResolvedValue({
      businessId: BUSINESS_ID,
      subscriptionModelId: SEEDED_PLAN_ID,
      plan: "Basic",
    });

    const res = await put(path, OWNER_TOKEN(), { subscriptionModelId: SEEDED_PLAN_ID });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(mockPrisma.subscription.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { businessId: BUSINESS_ID },
        data: expect.objectContaining({ subscriptionModelId: SEEDED_PLAN_ID }),
      })
    );
  });

  it("still 404s when the plan does not exist", async () => {
    mockPrisma.subscriptionModel.findUnique.mockResolvedValue(null);

    const res = await put(path, OWNER_TOKEN(), { subscriptionModelId: "no-such-plan" });
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error.message).toBe("Plan not found");
    expect(mockPrisma.subscription.update).not.toHaveBeenCalled();
  });

  it("rejects an empty id without touching the database", async () => {
    const res = await put(path, OWNER_TOKEN(), { subscriptionModelId: "" });
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(mockPrisma.subscriptionModel.findUnique).not.toHaveBeenCalled();
  });
});
