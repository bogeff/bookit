import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import type { Server } from "http";
import type { AddressInfo } from "net";

// ─────────────────────────────────────────────────────────────────────────────
// The outage these endpoints exist for: from 2026-11-17 the Neon project
// answered HTTP 402 and every database-backed route returned 500, while
// /health returned 200 for ten days because it never queried anything.
//
// These tests boot the real app and assert the two things that were missing:
// /health now *reports* the database state without querying, and /health/ready
// fails with 503 when the database cannot be reached.
// → 2026-11-27-single-production-environment
// ─────────────────────────────────────────────────────────────────────────────

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.$queryRaw = vi.fn();
  self.business = { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn() };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));

import { createApp } from "../app";
import { resetDatabaseHealth } from "../lib/db-health";
import { resetDatabaseProbeCache } from "../lib/db-probe";

let server: Server;
let baseUrl: string;

const quotaError = () =>
  new Error("Server error (HTTP status 402): Your account or project has exceeded the quota.");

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

beforeEach(() => {
  vi.clearAllMocks();
  resetDatabaseHealth();
  resetDatabaseProbeCache();
  mockPrisma.$queryRaw.mockResolvedValue([{ "1": 1 }]);
});

describe("GET /health — liveness", () => {
  it("is 200 and never queries the database", async () => {
    const res = await fetch(`${baseUrl}/health`);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.ts).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    // The whole point: no query. A query here would hold a scale-to-zero
    // compute awake, since Railway hits this path every few seconds.
    expect(mockPrisma.$queryRaw).not.toHaveBeenCalled();
  });

  it("reports an unknown database before anything has been observed", async () => {
    const res = await fetch(`${baseUrl}/health`);
    const body = await res.json();
    expect(body.database.state).toBe("unknown");
    expect(body.database.errorsRecent).toBe(0);
  });

  it("stays 200 when the database is failing, so Railway's healthcheck is unaffected", async () => {
    mockPrisma.$queryRaw.mockRejectedValue(quotaError());
    await fetch(`${baseUrl}/health/ready`); // produce an observation

    const res = await fetch(`${baseUrl}/health`);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.database.state).toBe("failing");
  });

  it("surfaces the failure a real request hit, without a probe of its own", async () => {
    // A database-backed route blowing up is what the error handler observes.
    mockPrisma.business.findMany.mockRejectedValue(quotaError());
    mockPrisma.business.findFirst.mockRejectedValue(quotaError());
    mockPrisma.business.findUnique.mockRejectedValue(quotaError());

    const failed = await fetch(`${baseUrl}/api/v1/public/businesses/search?q=a`);
    expect(failed.status).toBe(500);

    const res = await fetch(`${baseUrl}/health`);
    const body = await res.json();

    expect(body.database.state).toBe("failing");
    expect(body.database.errorsRecent).toBeGreaterThanOrEqual(1);
    expect(body.database.lastErrorAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(mockPrisma.$queryRaw).not.toHaveBeenCalled();
  });
});

describe("GET /health/ready — readiness", () => {
  it("is 200 and ready when the database answers", async () => {
    const res = await fetch(`${baseUrl}/health/ready`);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.status).toBe("ready");
    expect(body.database.probe).toMatchObject({ ok: true, cached: false });
    expect(mockPrisma.$queryRaw).toHaveBeenCalledOnce();
  });

  it("is 503 and degraded when the database is unreachable", async () => {
    mockPrisma.$queryRaw.mockRejectedValue(quotaError());

    const res = await fetch(`${baseUrl}/health/ready`);
    const body = await res.json();

    expect(res.status).toBe(503);
    expect(body.status).toBe("degraded");
    expect(body.database.state).toBe("failing");
    expect(body.database.probe.error).toContain("exceeded the quota");
  });

  it("does not query again within the cache window", async () => {
    await fetch(`${baseUrl}/health/ready`);
    const second = await fetch(`${baseUrl}/health/ready`);
    const body = await second.json();

    expect(second.status).toBe(200);
    expect(body.database.probe.cached).toBe(true);
    expect(mockPrisma.$queryRaw).toHaveBeenCalledOnce();
  });

  it("keeps answering 503 from the cache while an outage lasts", async () => {
    mockPrisma.$queryRaw.mockRejectedValue(quotaError());
    await fetch(`${baseUrl}/health/ready`);

    const second = await fetch(`${baseUrl}/health/ready`);
    expect(second.status).toBe(503);
    expect(mockPrisma.$queryRaw).toHaveBeenCalledOnce();
  });
});
