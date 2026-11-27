import { describe, it, expect, vi, beforeEach } from "vitest";

const mockPrisma = vi.hoisted(() => ({ $queryRaw: vi.fn() }));
vi.mock("./prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));

import { PROBE_CACHE_MS, probeDatabase, resetDatabaseProbeCache } from "./db-probe";
import { databaseHealth, resetDatabaseHealth } from "./db-health";

const T0 = Date.UTC(2026, 10, 27, 12, 0, 0);

beforeEach(() => {
  vi.clearAllMocks();
  resetDatabaseProbeCache();
  resetDatabaseHealth();
  mockPrisma.$queryRaw.mockResolvedValue([{ "1": 1 }]);
});

describe("probeDatabase", () => {
  it("queries once and reports success", async () => {
    const result = await probeDatabase(T0);

    expect(result.ok).toBe(true);
    expect(result.cached).toBe(false);
    expect(result.at).toBe(new Date(T0).toISOString());
    expect(mockPrisma.$queryRaw).toHaveBeenCalledOnce();
  });

  it("records the success so /health can report it without querying", async () => {
    await probeDatabase(T0);
    expect(databaseHealth(T0).state).toBe("ok");
  });

  it("reports failure, with the driver's message, and records it", async () => {
    const err = new Error("Server error (HTTP status 402): Your account or project has exceeded the quota.");
    mockPrisma.$queryRaw.mockRejectedValue(err);

    const result = await probeDatabase(T0);

    expect(result.ok).toBe(false);
    expect(result.error).toContain("exceeded the quota");
    expect(databaseHealth(T0).state).toBe("failing");
  });

  it("does not throw when the query rejects", async () => {
    mockPrisma.$queryRaw.mockRejectedValue(new Error("boom"));
    await expect(probeDatabase(T0)).resolves.toMatchObject({ ok: false });
  });

  // The cache is what stops a monitor turning one check into a wake-up every
  // few seconds — the thing that exhausted the Neon allowance.
  it("serves a repeat call from the cache without querying again", async () => {
    await probeDatabase(T0);
    const second = await probeDatabase(T0 + 1_000);

    expect(second.cached).toBe(true);
    expect(second.ok).toBe(true);
    expect(mockPrisma.$queryRaw).toHaveBeenCalledOnce();
  });

  it("reports the time of the probe that ran, not of the cache hit", async () => {
    await probeDatabase(T0);
    const second = await probeDatabase(T0 + 5_000);
    expect(second.at).toBe(new Date(T0).toISOString());
  });

  it("caches a failure too, error message included", async () => {
    mockPrisma.$queryRaw.mockRejectedValue(new Error("quota"));
    await probeDatabase(T0);
    const second = await probeDatabase(T0 + 1_000);

    expect(second).toMatchObject({ ok: false, cached: true, error: "quota" });
    expect(mockPrisma.$queryRaw).toHaveBeenCalledOnce();
  });

  it("queries again once the cache has expired", async () => {
    await probeDatabase(T0);
    const later = await probeDatabase(T0 + PROBE_CACHE_MS + 1);

    expect(later.cached).toBe(false);
    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it("times out rather than hanging on a database that never answers", async () => {
    vi.useFakeTimers();
    try {
      mockPrisma.$queryRaw.mockReturnValue(new Promise(() => {})); // never settles
      const pending = probeDatabase(T0);
      await vi.advanceTimersByTimeAsync(10_000);

      const result = await pending;
      expect(result.ok).toBe(false);
      expect(result.error).toContain("timed out");
    } finally {
      vi.useRealTimers();
    }
  });

  it("resetDatabaseProbeCache forces the next probe to run", async () => {
    await probeDatabase(T0);
    resetDatabaseProbeCache();
    await probeDatabase(T0 + 1_000);
    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(2);
  });
});
