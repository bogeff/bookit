import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Request, Response, NextFunction } from "express";

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.businessModule = { findMany: vi.fn() };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));

import { requireFeature, denyImpersonation } from "./feature.middleware";

function mockRes(): Response {
  const res = {} as Response;
  res.json = vi.fn().mockReturnValue(res);
  res.status = vi.fn().mockReturnValue(res);
  return res;
}

function clientReq(businessId?: string, extra: Record<string, unknown> = {}): Request {
  return {
    user: { sub: "u1", role: "clientAdmin", businessId, ...extra },
  } as unknown as Request;
}

/** The rows `business_modules` would return for these module keys. */
function enabled(...moduleKeys: string[]) {
  mockPrisma.businessModule.findMany.mockResolvedValue(
    moduleKeys.map((moduleKey) => ({ moduleKey })),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("requireFeature", () => {
  it("refuses a request with no business scope", async () => {
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    await requireFeature("dental_chart")(clientReq(undefined), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
    // It must not even ask the database — there is nothing to ask about.
    expect(mockPrisma.businessModule.findMany).not.toHaveBeenCalled();
  });

  it("refuses a business whose dental module is not enabled", async () => {
    enabled();
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    await requireFeature("dental_chart")(clientReq("biz-1"), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ code: "FEATURE_NOT_ENABLED", feature: "dental_chart" }),
      }),
    );
    expect(next).not.toHaveBeenCalled();
  });

  it("admits a business whose dental module is enabled", async () => {
    enabled("dental");
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    await requireFeature("dental_chart")(clientReq("biz-1"), res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  // The base module has no row. A business with an empty `business_modules`
  // still owns everything Reservations grants, or buying an add-on would be the
  // only way to keep taking bookings.
  it("admits a base-module key with no module rows at all", async () => {
    enabled();
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    await requireFeature("bookings")(clientReq("biz-1"), res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("scopes the lookup to the request's business and to live modules only", async () => {
    enabled("dental");
    await requireFeature("dental_chart")(clientReq("biz-7"), mockRes(), vi.fn() as NextFunction);
    expect(mockPrisma.businessModule.findMany).toHaveBeenCalledWith({
      where: { businessId: "biz-7", disabledAt: null },
      select: { moduleKey: true },
    });
  });

  // A revoked module keeps its row with `disabledAt` set, so the refusal has to
  // come from the query's filter rather than from the row's absence.
  it("refuses once the module is revoked, though its row survives", async () => {
    // `disabledAt: null` in the where-clause means a revoked row simply does
    // not come back.
    enabled();
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    await requireFeature("dental_chart")(clientReq("biz-1"), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("passes a database failure to the error handler rather than admitting", async () => {
    const boom = new Error("db down");
    mockPrisma.businessModule.findMany.mockRejectedValue(boom);
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    await requireFeature("dental_chart")(clientReq("biz-1"), res, next);
    expect(next).toHaveBeenCalledWith(boom);
    expect(res.status).not.toHaveBeenCalled();
  });
});

describe("denyImpersonation", () => {
  // DISC-22: clinical records are Article 9 data, nothing audits reads, and an
  // admin's ghost session must not be a silent window into a patient's chart.
  it("refuses an impersonated session", () => {
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    denyImpersonation(clientReq("biz-1", { impersonating: true, originalAdminId: "a1" }), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ code: "IMPERSONATION_FORBIDDEN" }),
      }),
    );
    expect(next).not.toHaveBeenCalled();
  });

  it("admits an ordinary session", () => {
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    denyImpersonation(clientReq("biz-1"), res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("admits a session where the flag is explicitly false", () => {
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    denyImpersonation(clientReq("biz-1", { impersonating: false }), res, next);
    expect(next).toHaveBeenCalledOnce();
  });
});
