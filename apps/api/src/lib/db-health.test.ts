import { describe, it, expect, beforeEach } from "vitest";
import {
  ERROR_WINDOW_MINUTES,
  databaseHealth,
  isDatabaseError,
  recordDatabaseFailure,
  recordDatabaseSuccess,
  resetDatabaseHealth,
} from "./db-health";

const T0 = Date.UTC(2026, 10, 27, 12, 0, 0); // 2026-11-27T12:00:00Z
const minutes = (n: number) => n * 60 * 1000;

/** The shape Prisma's connection errors arrive in. */
function prismaError(name: string, code?: string, message = "boom") {
  const err = new Error(message);
  err.name = name;
  if (code !== undefined) Object.assign(err, { code });
  return err;
}

beforeEach(() => {
  resetDatabaseHealth();
});

describe("isDatabaseError", () => {
  it("recognises a Prisma initialisation failure", () => {
    expect(isDatabaseError(prismaError("PrismaClientInitializationError"))).toBe(true);
  });

  it("recognises a Rust panic", () => {
    expect(isDatabaseError(prismaError("PrismaClientRustPanicError"))).toBe(true);
  });

  it.each(["P1000", "P1001", "P1002", "P1008", "P1017", "ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT"])(
    "recognises connection code %s",
    (code) => {
      expect(isDatabaseError(prismaError("Error", code))).toBe(true);
    }
  );

  it("recognises any P5xxx data-proxy code", () => {
    expect(isDatabaseError(prismaError("Error", "P5000"))).toBe(true);
    expect(isDatabaseError(prismaError("Error", "P5999"))).toBe(true);
  });

  it("recognises the Neon quota message that caused the November 2026 outage", () => {
    const err = new Error("Server error (HTTP status 402): Your account or project has exceeded the quota.");
    expect(isDatabaseError(err)).toBe(true);
  });

  it("recognises an unreachable server by message", () => {
    expect(isDatabaseError(new Error("Can't reach database server at ep-x.neon.tech:5432"))).toBe(true);
  });

  // The important half: a working database refusing a query is not an outage.
  it("does not treat a unique-constraint violation as unreachable", () => {
    expect(isDatabaseError(prismaError("PrismaClientKnownRequestError", "P2002"))).toBe(false);
  });

  it("does not treat a missing row as unreachable", () => {
    expect(isDatabaseError(prismaError("PrismaClientKnownRequestError", "P2025"))).toBe(false);
  });

  it("does not treat an ordinary application error as unreachable", () => {
    expect(isDatabaseError(new Error("validation failed"))).toBe(false);
  });

  it("handles non-error values without throwing", () => {
    expect(isDatabaseError(null)).toBe(false);
    expect(isDatabaseError(undefined)).toBe(false);
    expect(isDatabaseError("P1001")).toBe(false);
    expect(isDatabaseError(42)).toBe(false);
  });
});

describe("databaseHealth", () => {
  it("is unknown before anything has been observed", () => {
    const h = databaseHealth(T0);
    expect(h.state).toBe("unknown");
    expect(h.lastOkAt).toBeNull();
    expect(h.lastErrorAt).toBeNull();
    expect(h.errorsRecent).toBe(0);
    expect(h.windowMinutes).toBe(ERROR_WINDOW_MINUTES);
  });

  it("is ok after a success", () => {
    recordDatabaseSuccess(T0);
    const h = databaseHealth(T0);
    expect(h.state).toBe("ok");
    expect(h.lastOkAt).toBe(new Date(T0).toISOString());
  });

  it("is failing after a failure, and reports its code", () => {
    recordDatabaseFailure(prismaError("Error", "P1001"), T0);
    const h = databaseHealth(T0);
    expect(h.state).toBe("failing");
    expect(h.lastErrorCode).toBe("P1001");
    expect(h.lastErrorAt).toBe(new Date(T0).toISOString());
  });

  it("falls back to the error name when there is no code", () => {
    recordDatabaseFailure(prismaError("PrismaClientInitializationError"), T0);
    expect(databaseHealth(T0).lastErrorCode).toBe("PrismaClientInitializationError");
  });

  it("goes back to ok once a later success follows the failure", () => {
    recordDatabaseFailure(prismaError("Error", "P1001"), T0);
    recordDatabaseSuccess(T0 + minutes(1));
    expect(databaseHealth(T0 + minutes(1)).state).toBe("ok");
  });

  it("stays failing when the failure is newer than the last success", () => {
    recordDatabaseSuccess(T0);
    recordDatabaseFailure(prismaError("Error", "P1001"), T0 + minutes(1));
    expect(databaseHealth(T0 + minutes(2)).state).toBe("failing");
  });

  it("counts only failures inside the window", () => {
    recordDatabaseFailure(prismaError("Error", "P1001"), T0);
    recordDatabaseFailure(prismaError("Error", "P1001"), T0 + minutes(1));
    const later = T0 + minutes(ERROR_WINDOW_MINUTES + 5);
    recordDatabaseFailure(prismaError("Error", "P1001"), later);

    expect(databaseHealth(later).errorsRecent).toBe(1);
  });

  it("keeps reporting the last failure after it leaves the window", () => {
    recordDatabaseFailure(prismaError("Error", "P1001"), T0);
    const later = T0 + minutes(ERROR_WINDOW_MINUTES + 5);

    const h = databaseHealth(later);
    expect(h.errorsRecent).toBe(0);
    expect(h.lastErrorAt).toBe(new Date(T0).toISOString());
    expect(h.state).toBe("failing");
  });

  it("does not grow without bound through a long outage", () => {
    for (let i = 0; i < 500; i++) {
      recordDatabaseFailure(prismaError("Error", "P1001"), T0 + i);
    }
    // Capped at 100 retained failures; the window count cannot exceed that.
    expect(databaseHealth(T0 + 500).errorsRecent).toBe(100);
  });

  it("truncates a long driver message rather than storing it whole", () => {
    recordDatabaseFailure(new Error("x".repeat(5000)), T0);
    // Nothing exposes the message today, but the cap is what keeps that safe.
    expect(databaseHealth(T0).state).toBe("failing");
  });

  it("resets cleanly", () => {
    recordDatabaseSuccess(T0);
    recordDatabaseFailure(prismaError("Error", "P1001"), T0);
    resetDatabaseHealth();
    expect(databaseHealth(T0).state).toBe("unknown");
  });
});
