import { describe, it, expect, vi } from "vitest";
import { z } from "zod";
import type { Response } from "express";
import {
  ok,
  created,
  noContent,
  error,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  internalError,
  parseBody,
  parsePagination,
  paginated,
  DEFAULT_PAGE_LIMIT,
  MAX_PAGE_LIMIT,
} from "./respond";

function mockRes(): Response & { _status: number; _body: unknown } {
  const res: Partial<Response> & { _status: number; _body: unknown } = {
    _status: 200,
    _body: undefined,
  };
  res.status = vi.fn((code: number) => {
    res._status = code;
    return res as Response;
  }) as unknown as Response["status"];
  res.json = vi.fn((body: unknown) => {
    res._body = body;
    return res as Response;
  }) as unknown as Response["json"];
  return res as Response & { _status: number; _body: unknown };
}

// ── ok / created / noContent ─────────────────────────────────────────────────

describe("ok", () => {
  it("returns 200 with {success: true, data}", () => {
    const res = mockRes();
    ok(res, { id: "x" });
    expect(res._status).toBe(200);
    expect(res._body).toEqual({ success: true, data: { id: "x" } });
  });

  it("respects a custom status code", () => {
    const res = mockRes();
    ok(res, "thing", 202);
    expect(res._status).toBe(202);
  });

  it("accepts a null data payload", () => {
    const res = mockRes();
    ok(res, null);
    expect(res._body).toEqual({ success: true, data: null });
  });
});

describe("created", () => {
  it("returns 201", () => {
    const res = mockRes();
    created(res, { id: "new" });
    expect(res._status).toBe(201);
    expect(res._body).toEqual({ success: true, data: { id: "new" } });
  });
});

describe("noContent", () => {
  it("returns 200 with data:null", () => {
    const res = mockRes();
    noContent(res);
    expect(res._status).toBe(200);
    expect(res._body).toEqual({ success: true, data: null });
  });
});

// ── error helpers ────────────────────────────────────────────────────────────

describe("error", () => {
  it("returns the supplied code + message + status", () => {
    const res = mockRes();
    error(res, 418, "TEAPOT", "I'm a teapot");
    expect(res._status).toBe(418);
    expect(res._body).toEqual({
      success: false,
      error: { code: "TEAPOT", message: "I'm a teapot" },
    });
  });

  it("includes details when provided", () => {
    const res = mockRes();
    error(res, 400, "X", "y", { field: "bad" });
    expect((res._body as { error: { details: unknown } }).error.details).toEqual({ field: "bad" });
  });

  it("omits details when not provided", () => {
    const res = mockRes();
    error(res, 400, "X", "y");
    expect(res._body as { error: object }).toEqual({
      success: false,
      error: { code: "X", message: "y" },
    });
  });
});

describe("badRequest", () => {
  it("returns 400 with VALIDATION_ERROR", () => {
    const res = mockRes();
    badRequest(res, "nope");
    expect(res._status).toBe(400);
    expect((res._body as { error: { code: string } }).error.code).toBe("VALIDATION_ERROR");
  });
});

describe("unauthorized", () => {
  it("returns 401 with UNAUTHORIZED", () => {
    const res = mockRes();
    unauthorized(res);
    expect(res._status).toBe(401);
    expect((res._body as { error: { code: string } }).error.code).toBe("UNAUTHORIZED");
  });

  it("accepts a custom message", () => {
    const res = mockRes();
    unauthorized(res, "session expired");
    expect((res._body as { error: { message: string } }).error.message).toBe("session expired");
  });
});

describe("forbidden", () => {
  it("returns 403 with FORBIDDEN", () => {
    const res = mockRes();
    forbidden(res);
    expect(res._status).toBe(403);
    expect((res._body as { error: { code: string } }).error.code).toBe("FORBIDDEN");
  });
});

describe("notFound", () => {
  it("returns 404 with NOT_FOUND", () => {
    const res = mockRes();
    notFound(res);
    expect(res._status).toBe(404);
    expect((res._body as { error: { code: string } }).error.code).toBe("NOT_FOUND");
  });
});

describe("conflict", () => {
  it("returns 409 with the supplied code", () => {
    const res = mockRes();
    conflict(res, "ALREADY_EXISTS", "duplicate");
    expect(res._status).toBe(409);
    expect((res._body as { error: { code: string } }).error.code).toBe("ALREADY_EXISTS");
  });
});

describe("internalError", () => {
  it("returns 500 with INTERNAL_ERROR", () => {
    const res = mockRes();
    internalError(res);
    expect(res._status).toBe(500);
    expect((res._body as { error: { code: string } }).error.code).toBe("INTERNAL_ERROR");
  });
});

// ── parseBody ────────────────────────────────────────────────────────────────

describe("parseBody", () => {
  const schema = z.object({ name: z.string().min(1) });

  it("returns the parsed data on success", () => {
    const res = mockRes();
    const data = parseBody({ name: "alice" }, schema, res);
    expect(data).toEqual({ name: "alice" });
    expect(res.json).not.toHaveBeenCalled();
  });

  it("returns null and sends 400 on validation failure", () => {
    const res = mockRes();
    const data = parseBody({}, schema, res);
    expect(data).toBeNull();
    expect(res._status).toBe(400);
    expect((res._body as { error: { code: string } }).error.code).toBe("VALIDATION_ERROR");
  });

  it("includes zod's flattened error details in the response", () => {
    const res = mockRes();
    parseBody({ name: "" }, schema, res);
    const details = (res._body as { error: { details: unknown } }).error.details;
    expect(details).toBeDefined();
    expect(details).toHaveProperty("fieldErrors");
  });
});

// ── parsePagination ──────────────────────────────────────────────────────────

describe("parsePagination", () => {
  it("returns defaults when no query params are present", () => {
    expect(parsePagination({})).toEqual({
      page: 1,
      limit: DEFAULT_PAGE_LIMIT,
      offset: 0,
    });
  });

  it("respects valid page and limit", () => {
    expect(parsePagination({ page: "3", limit: "10" })).toEqual({
      page: 3,
      limit: 10,
      offset: 20,
    });
  });

  it("clamps page to a minimum of 1 for negative or 0 values", () => {
    expect(parsePagination({ page: "-1" }).page).toBe(1);
    expect(parsePagination({ page: "0" }).page).toBe(1);
  });

  it("clamps limit above MAX_PAGE_LIMIT", () => {
    expect(parsePagination({ limit: "1000" }).limit).toBe(MAX_PAGE_LIMIT);
  });

  it("clamps limit to a minimum of 1", () => {
    expect(parsePagination({ limit: "0" }).limit).toBe(1);
    expect(parsePagination({ limit: "-5" }).limit).toBe(1);
  });

  it("falls back to defaults when params are not numeric", () => {
    expect(parsePagination({ page: "abc", limit: "xyz" })).toEqual({
      page: 1,
      limit: DEFAULT_PAGE_LIMIT,
      offset: 0,
    });
  });

  it("computes offset correctly from page and limit", () => {
    expect(parsePagination({ page: "5", limit: "20" }).offset).toBe(80);
  });
});

// ── paginated ────────────────────────────────────────────────────────────────

describe("paginated", () => {
  it("returns items + total + pagination metadata", () => {
    const res = mockRes();
    paginated(res, [{ id: 1 }, { id: 2 }], 47, { page: 2, limit: 10 });
    expect(res._body).toEqual({
      success: true,
      data: { items: [{ id: 1 }, { id: 2 }], total: 47, page: 2, totalPages: 5 },
    });
  });

  it("computes totalPages with ceiling for partial last page", () => {
    const res = mockRes();
    paginated(res, [], 101, { page: 1, limit: 20 });
    expect((res._body as { data: { totalPages: number } }).data.totalPages).toBe(6);
  });

  it("returns totalPages = 1 when total is 0 (UI expects at least 1 page)", () => {
    const res = mockRes();
    paginated(res, [], 0, { page: 1, limit: 20 });
    expect((res._body as { data: { totalPages: number } }).data.totalPages).toBe(1);
  });

  it("returns totalPages = 1 when total equals the limit exactly", () => {
    const res = mockRes();
    paginated(res, [], 20, { page: 1, limit: 20 });
    expect((res._body as { data: { totalPages: number } }).data.totalPages).toBe(1);
  });
});
