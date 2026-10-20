import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import type { Server } from "http";
import type { AddressInfo } from "net";

// ─────────────────────────────────────────────────────────────────────────────
// True HTTP integration tests: boot the real Express app from createApp() on an
// ephemeral port and drive it over fetch(). Only the Prisma singleton and the
// external SMS/email transports are mocked — every middleware (auth, role,
// tenant, rate-limit) and route runs for real. This exercises the security
// guards end-to-end, which unit tests on the service layer can't.
// ─────────────────────────────────────────────────────────────────────────────

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.$transaction = vi.fn((fn: any) => (typeof fn === "function" ? fn(self) : Promise.all(fn)));
  self.user = { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() };
  self.business = { findUnique: vi.fn(), findFirst: vi.fn() };
  self.staffMember = { findFirst: vi.fn() };
  self.auditLog = { create: vi.fn().mockResolvedValue({}) };
  self.refreshToken = { updateMany: vi.fn().mockResolvedValue({}) };
  self.bannedPhone = { findUnique: vi.fn().mockResolvedValue(null) };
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

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.bannedPhone.findUnique.mockResolvedValue(null);
  mockPrisma.auditLog.create.mockResolvedValue({});
  mockPrisma.refreshToken.updateMany.mockResolvedValue({});
});

function authHeader(payload: Parameters<typeof signAccessToken>[0]) {
  return { Authorization: `Bearer ${signAccessToken(payload)}` };
}

const ADMIN = { sub: "admin-1", role: "internalAdmin" as const };
const MANAGER = { sub: "mgr-1", role: "internalManager" as const };

// ── Impersonation guard ──────────────────────────────────────────────────────

describe("POST /api/v1/internal/impersonate", () => {
  it("401s without a token", async () => {
    const res = await fetch(`${baseUrl}/api/v1/internal/impersonate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "11111111-1111-1111-1111-111111111111" }),
    });
    expect(res.status).toBe(401);
  });

  it("403s for internalManager (PRD: no impersonation)", async () => {
    const res = await fetch(`${baseUrl}/api/v1/internal/impersonate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader(MANAGER) },
      body: JSON.stringify({ userId: "11111111-1111-1111-1111-111111111111" }),
    });
    expect(res.status).toBe(403);
    // The role guard must fire before any DB lookup.
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("allows internalAdmin to impersonate a clientAdmin", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "client-1", role: "clientAdmin", firstName: "C", lastName: "A", email: "c@a.com",
    });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1", name: "Biz" });

    const res = await fetch(`${baseUrl}/api/v1/internal/impersonate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader(ADMIN) },
      body: JSON.stringify({ userId: "22222222-2222-2222-2222-222222222222" }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: boolean; data: { token: string } };
    expect(json.success).toBe(true);
    expect(json.data.token).toBeTruthy();
    expect(mockPrisma.auditLog.create).toHaveBeenCalled();
  });
});

// ── Password-reset privilege guard ───────────────────────────────────────────

describe("POST /api/v1/internal/users/:userId/reset-password", () => {
  it("403s when internalManager targets an internalAdmin", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "admin-2", email: "a@b.com", firstName: "A", lastName: "B", role: "internalAdmin",
    });

    const res = await fetch(`${baseUrl}/api/v1/internal/users/admin-2/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader(MANAGER) },
      body: JSON.stringify({ newPassword: "new-strong-password" }),
    });
    expect(res.status).toBe(403);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("allows internalManager to reset a clientAdmin password", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "client-9", email: "c@d.com", firstName: "C", lastName: "D", role: "clientAdmin",
    });
    mockPrisma.user.update.mockResolvedValue({});

    const res = await fetch(`${baseUrl}/api/v1/internal/users/client-9/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader(MANAGER) },
      body: JSON.stringify({ newPassword: "new-strong-password" }),
    });
    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalled();
    // Existing sessions must be revoked on reset.
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalled();
  });

  it("allows internalAdmin to reset another internal account", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "mgr-2", email: "m@n.com", firstName: "M", lastName: "N", role: "internalManager",
    });
    mockPrisma.user.update.mockResolvedValue({});

    const res = await fetch(`${baseUrl}/api/v1/internal/users/mgr-2/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader(ADMIN) },
      body: JSON.stringify({ newPassword: "new-strong-password" }),
    });
    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalled();
  });
});

// ── Cross-role access ────────────────────────────────────────────────────────

describe("internal routes reject non-internal roles", () => {
  it("403s a clientAdmin hitting the internal dashboard", async () => {
    const res = await fetch(`${baseUrl}/api/v1/internal/dashboard`, {
      headers: authHeader({ sub: "c1", role: "clientAdmin", businessId: "b1" }),
    });
    expect(res.status).toBe(403);
  });
});
