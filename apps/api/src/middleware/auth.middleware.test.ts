import { describe, it, expect, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { authenticate, requireRole } from "./auth.middleware";
import { signAccessToken } from "../lib/jwt";

function mockReq(headers: Record<string, string> = {}): Request {
  return { headers } as unknown as Request;
}

function mockRes(): Response {
  const res = {} as Response;
  res.json = vi.fn().mockReturnValue(res);
  res.status = vi.fn().mockReturnValue(res);
  return res;
}

describe("authenticate", () => {
  it("returns 401 when Authorization header is absent", () => {
    const req = mockReq();
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    authenticate(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 401 when Authorization header uses a non-Bearer scheme", () => {
    const req = mockReq({ authorization: "Basic abc123" });
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    authenticate(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 401 for a malformed Bearer token", () => {
    const req = mockReq({ authorization: "Bearer not.a.real.token" });
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    authenticate(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("calls next() and attaches req.user for a valid token", () => {
    const token = signAccessToken({ sub: "u1", role: "clientAdmin", businessId: "b1" });
    const req = mockReq({ authorization: `Bearer ${token}` });
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    authenticate(req, res, next);
    expect(next).toHaveBeenCalledOnce();
    expect((req as any).user.sub).toBe("u1");
    expect((req as any).user.role).toBe("clientAdmin");
  });

  it("attaches all payload fields to req.user", () => {
    const token = signAccessToken({
      sub: "u1",
      role: "internalAdmin",
      impersonating: true,
      originalAdminId: "admin-1",
    });
    const req = mockReq({ authorization: `Bearer ${token}` });
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    authenticate(req, res, next);
    expect((req as any).user.impersonating).toBe(true);
  });
});

describe("requireRole", () => {
  it("calls next() when the user holds an allowed role", () => {
    const req = { user: { sub: "u1", role: "internalAdmin" } } as unknown as Request;
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    requireRole("internalAdmin")(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it("allows any matching role from a list", () => {
    const req = { user: { sub: "u1", role: "clientManager" } } as unknown as Request;
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    requireRole("clientAdmin", "clientManager")(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it("returns 403 when the user has an insufficient role", () => {
    const req = { user: { sub: "u1", role: "user" } } as unknown as Request;
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    requireRole("internalAdmin", "internalManager")(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 401 when req.user is not set", () => {
    const req = {} as Request;
    const res = mockRes();
    const next = vi.fn() as NextFunction;
    requireRole("clientAdmin")(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});
