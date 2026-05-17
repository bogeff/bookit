import { describe, it, expect, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { tenantGuard, assertBusinessScope } from "./tenant.middleware";

function mockRes(): Response {
  const res = {} as Response;
  res.json = vi.fn().mockReturnValue(res);
  res.status = vi.fn().mockReturnValue(res);
  return res;
}

describe("tenantGuard", () => {
  it("returns 403 when req.user has no businessId", () => {
    const req = { user: { sub: "u1", role: "clientAdmin" } } as unknown as Request;
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    tenantGuard(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 403 when req.user is absent entirely", () => {
    const req = {} as Request;
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    tenantGuard(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("calls next() when req.user has a businessId", () => {
    const req = {
      user: { sub: "u1", role: "clientAdmin", businessId: "biz-123" },
    } as unknown as Request;
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    tenantGuard(req, res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });
});

describe("assertBusinessScope", () => {
  it("returns true when resource and token businessIds match", () => {
    const res = mockRes();
    const result = assertBusinessScope(res, "biz-123", "biz-123");
    expect(result).toBe(true);
    expect(res.status).not.toHaveBeenCalled();
  });

  it("returns false and responds 403 when businessIds do not match", () => {
    const res = mockRes();
    const result = assertBusinessScope(res, "biz-123", "biz-456");
    expect(result).toBe(false);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it("returns false even when one businessId is an empty string", () => {
    const res = mockRes();
    const result = assertBusinessScope(res, "biz-123", "");
    expect(result).toBe(false);
    expect(res.status).toHaveBeenCalledWith(403);
  });
});
