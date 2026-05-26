import { describe, it, expect, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { asyncHandler } from "./async-handler";

function mockArgs() {
  const req = {} as Request;
  const res = {} as Response;
  const next = vi.fn() as unknown as NextFunction;
  return { req, res, next };
}

describe("asyncHandler", () => {
  it("invokes the wrapped handler with req/res/next", async () => {
    const handler = vi.fn(async () => {});
    const wrapped = asyncHandler(handler);
    const { req, res, next } = mockArgs();
    await wrapped(req, res, next);
    expect(handler).toHaveBeenCalledWith(req, res, next);
  });

  it("does not call next() on successful resolution", async () => {
    const wrapped = asyncHandler(async () => {});
    const { req, res, next } = mockArgs();
    await wrapped(req, res, next);
    expect(next).not.toHaveBeenCalled();
  });

  // Regression: rejected promises in route handlers must propagate to the
  // Express error middleware via next(err), not become unhandled rejections.
  it("forwards a rejected promise to next(err)", async () => {
    const boom = new Error("boom");
    const wrapped = asyncHandler(async () => {
      throw boom;
    });
    const { req, res, next } = mockArgs();
    wrapped(req, res, next);
    // Allow the rejection's then() to schedule.
    await new Promise((r) => setImmediate(r));
    expect(next).toHaveBeenCalledWith(boom);
  });

  it("forwards a synchronous throw inside an async function", async () => {
    const wrapped = asyncHandler(async () => {
      // Throws synchronously from inside the async function — should still
      // be caught by the .catch in the wrapper.
      throw new TypeError("sync throw");
    });
    const { req, res, next } = mockArgs();
    wrapped(req, res, next);
    await new Promise((r) => setImmediate(r));
    expect(next).toHaveBeenCalledWith(expect.any(TypeError));
  });
});
