import { describe, it, expect, vi, beforeEach } from "vitest";
import bcrypt from "bcryptjs";

// Hoisted Prisma mock — every model used by the service.
const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.user = { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() };
  self.bannedEmail = { findUnique: vi.fn() };
  self.business = { findUnique: vi.fn(), findFirst: vi.fn() };
  self.staffMember = { findFirst: vi.fn() };
  self.refreshToken = { create: vi.fn(), update: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() };
  self.trustedDevice = { findUnique: vi.fn(), create: vi.fn(), delete: vi.fn() };
  self.platformConfig = { findUnique: vi.fn() };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));

vi.mock("../lib/jwt", () => ({
  signAccessToken: vi.fn(() => "signed-access"),
  signRefreshToken: vi.fn(() => "signed-refresh"),
  verifyRefreshToken: vi.fn((tok: string) => {
    if (tok === "valid-refresh") return { sub: "user-1" };
    throw new Error("bad");
  }),
}));

vi.mock("../lib/totp", () => ({
  generateTotpSecret: vi.fn(() => "TOTP_SECRET_BASE32"),
  generateTotpSetup: vi.fn(async () => ({ qrDataUrl: "data:image/png;base64,xxx" })),
  verifyTotpCode: vi.fn((code: string, secret: string) =>
    code === "123456" && secret === "real-secret",
  ),
  generateDeviceToken: vi.fn(() => "raw-device-token"),
  hashDeviceToken: vi.fn((raw: string) => `hash(${raw})`),
}));

vi.mock("./audit.service", () => ({ logAudit: vi.fn() }));
// Both helpers are fire-and-forget — the service does `.catch(console.error)`
// on the returned promise, so they MUST return a promise.
vi.mock("./app-notifications.service", () => ({
  checkAndNotifyOnboardingComplete: vi.fn().mockResolvedValue(undefined),
  ensureOnboardingReminder: vi.fn().mockResolvedValue(undefined),
}));

import {
  loginWithPassword,
  refreshTokens,
  revokeRefreshToken,
  resolveBusinessIdForUser,
  verifyTwoFactor,
  startTwoFactorSetup,
  verifyTwoFactorSetup,
} from "./auth.service";

beforeEach(() => {
  vi.clearAllMocks();
});

// ── resolveBusinessIdForUser ─────────────────────────────────────────────────

describe("resolveBusinessIdForUser", () => {
  it("returns the approved business id for clientAdmin", async () => {
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1" });
    const id = await resolveBusinessIdForUser("u1", "clientAdmin");
    expect(id).toBe("biz-1");
    expect(mockPrisma.business.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ownerId: "u1", status: "approved" } }),
    );
  });

  it("returns undefined for clientAdmin without an approved business", async () => {
    mockPrisma.business.findFirst.mockResolvedValue(null);
    const id = await resolveBusinessIdForUser("u1", "clientAdmin");
    expect(id).toBeUndefined();
  });

  it("returns the active staff member's businessId for clientManager", async () => {
    mockPrisma.staffMember.findFirst.mockResolvedValue({ businessId: "biz-2" });
    const id = await resolveBusinessIdForUser("u2", "clientManager");
    expect(id).toBe("biz-2");
  });

  it("returns undefined for clientManager with no active staff row", async () => {
    mockPrisma.staffMember.findFirst.mockResolvedValue(null);
    expect(await resolveBusinessIdForUser("u2", "clientManager")).toBeUndefined();
  });

  it("returns undefined for internalAdmin role", async () => {
    expect(await resolveBusinessIdForUser("u3", "internalAdmin")).toBeUndefined();
  });

  it("returns undefined for internalManager role", async () => {
    expect(await resolveBusinessIdForUser("u3", "internalManager")).toBeUndefined();
  });

  it("returns undefined for customer (user) role", async () => {
    expect(await resolveBusinessIdForUser("u4", "user")).toBeUndefined();
  });
});

// ── loginWithPassword ────────────────────────────────────────────────────────

describe("loginWithPassword", () => {
  async function userRecord(overrides: Record<string, unknown> = {}) {
    return {
      id: "u1",
      email: "a@b.com",
      firstName: "Alice",
      lastName: "Doe",
      role: "clientAdmin",
      passwordHash: await bcrypt.hash("correct-pw", 4),
      twoFactorEnabled: false,
      twoFactorSecret: null,
      ...overrides,
    };
  }

  it("returns invalid_credentials when the user does not exist", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    const result = await loginWithPassword("nobody@b.com", "pw", undefined);
    expect(result.kind).toBe("invalid_credentials");
  });

  it("returns invalid_credentials when the password does not match", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(await userRecord());
    const result = await loginWithPassword("a@b.com", "wrong-pw", undefined);
    expect(result.kind).toBe("invalid_credentials");
  });

  it("returns banned when the email is on bannedEmail", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(await userRecord());
    mockPrisma.bannedEmail.findUnique.mockResolvedValue({ email: "a@b.com" });
    const result = await loginWithPassword("a@b.com", "correct-pw", undefined);
    expect(result.kind).toBe("banned");
  });

  it("returns ok for an internalAdmin even with 2FA enabled (2FA is client-only)", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(
      await userRecord({ role: "internalAdmin", twoFactorEnabled: true, twoFactorSecret: "x" }),
    );
    mockPrisma.bannedEmail.findUnique.mockResolvedValue(null);
    mockPrisma.refreshToken.create.mockResolvedValue({});
    const result = await loginWithPassword("a@b.com", "correct-pw", undefined);
    expect(result.kind).toBe("ok");
  });

  it("requires 2FA for clientAdmin with 2FA enabled and no trusted device cookie", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(
      await userRecord({ twoFactorEnabled: true, twoFactorSecret: "x" }),
    );
    mockPrisma.bannedEmail.findUnique.mockResolvedValue(null);
    mockPrisma.platformConfig.findUnique.mockResolvedValue({ twoFaTrustDays: 7 });
    const result = await loginWithPassword("a@b.com", "correct-pw", undefined);
    expect(result.kind).toBe("two_fa_required");
    if (result.kind === "two_fa_required") {
      expect(result.tempToken).toBeTruthy();
      expect(result.trustedDeviceDays).toBe(7);
    }
  });

  it("skips 2FA when a valid trusted device cookie is supplied", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(
      await userRecord({ twoFactorEnabled: true, twoFactorSecret: "x" }),
    );
    mockPrisma.bannedEmail.findUnique.mockResolvedValue(null);
    mockPrisma.trustedDevice.findUnique.mockResolvedValue({
      userId: "u1",
      expiresAt: new Date(Date.now() + 86400000),
    });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1" });
    mockPrisma.refreshToken.create.mockResolvedValue({});
    mockPrisma.business.findUnique.mockResolvedValue({ name: "Biz" });

    const result = await loginWithPassword("a@b.com", "correct-pw", "raw-device-token");
    expect(result.kind).toBe("ok");
  });

  it("requires 2FA when the trusted device belongs to a different user", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(
      await userRecord({ twoFactorEnabled: true, twoFactorSecret: "x" }),
    );
    mockPrisma.bannedEmail.findUnique.mockResolvedValue(null);
    mockPrisma.trustedDevice.findUnique.mockResolvedValue({
      userId: "DIFFERENT_USER",
      expiresAt: new Date(Date.now() + 86400000),
    });
    mockPrisma.trustedDevice.delete.mockResolvedValue({});
    mockPrisma.platformConfig.findUnique.mockResolvedValue({ twoFaTrustDays: 14 });

    const result = await loginWithPassword("a@b.com", "correct-pw", "raw-device-token");
    expect(result.kind).toBe("two_fa_required");
    // Wrong-user device should be cleaned up.
    expect(mockPrisma.trustedDevice.delete).toHaveBeenCalled();
  });

  it("requires 2FA when the trusted device cookie is expired", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(
      await userRecord({ twoFactorEnabled: true, twoFactorSecret: "x" }),
    );
    mockPrisma.bannedEmail.findUnique.mockResolvedValue(null);
    mockPrisma.trustedDevice.findUnique.mockResolvedValue({
      userId: "u1",
      expiresAt: new Date(Date.now() - 1000),
    });
    mockPrisma.trustedDevice.delete.mockResolvedValue({});
    mockPrisma.platformConfig.findUnique.mockResolvedValue({ twoFaTrustDays: 14 });

    const result = await loginWithPassword("a@b.com", "correct-pw", "raw-device-token");
    expect(result.kind).toBe("two_fa_required");
  });

  it("returns ok with the correct businessId for an approved clientAdmin", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(await userRecord());
    mockPrisma.bannedEmail.findUnique.mockResolvedValue(null);
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-99" });
    mockPrisma.refreshToken.create.mockResolvedValue({});
    mockPrisma.business.findUnique.mockResolvedValue({ name: "Biz" });

    const result = await loginWithPassword("a@b.com", "correct-pw", undefined);
    expect(result.kind).toBe("ok");
    if (result.kind === "ok") {
      expect(result.user.businessId).toBe("biz-99");
      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
    }
  });

  it("creates a refresh token row on successful login", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(await userRecord());
    mockPrisma.bannedEmail.findUnique.mockResolvedValue(null);
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1" });
    mockPrisma.refreshToken.create.mockResolvedValue({});
    mockPrisma.business.findUnique.mockResolvedValue({ name: "Biz" });

    await loginWithPassword("a@b.com", "correct-pw", undefined);

    expect(mockPrisma.refreshToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: "u1" }),
      }),
    );
  });
});

// ── refreshTokens ────────────────────────────────────────────────────────────

describe("refreshTokens", () => {
  it("returns invalid_token when the token signature is bad", async () => {
    const result = await refreshTokens("bad-token");
    expect(result.kind).toBe("invalid_token");
  });

  it("returns invalid_token when the stored row is missing", async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue(null);
    const result = await refreshTokens("valid-refresh");
    expect(result.kind).toBe("invalid_token");
  });

  it("returns invalid_token when the token has been revoked", async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: "rt1",
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 100000),
    });
    const result = await refreshTokens("valid-refresh");
    expect(result.kind).toBe("invalid_token");
  });

  it("returns invalid_token when the token has expired", async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: "rt1",
      revokedAt: null,
      expiresAt: new Date(Date.now() - 1000),
    });
    const result = await refreshTokens("valid-refresh");
    expect(result.kind).toBe("invalid_token");
  });

  it("rotates: revokes the old token and issues a new pair", async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: "rt1",
      revokedAt: null,
      expiresAt: new Date(Date.now() + 100000),
    });
    mockPrisma.user.findUnique.mockResolvedValue({ id: "user-1", role: "clientAdmin" });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1" });
    mockPrisma.refreshToken.update.mockResolvedValue({});
    mockPrisma.refreshToken.create.mockResolvedValue({});

    const result = await refreshTokens("valid-refresh");

    expect(result.kind).toBe("ok");
    expect(mockPrisma.refreshToken.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "rt1" },
        data: expect.objectContaining({ revokedAt: expect.any(Date) }),
      }),
    );
    expect(mockPrisma.refreshToken.create).toHaveBeenCalled();
  });
});

// ── revokeRefreshToken ───────────────────────────────────────────────────────

describe("revokeRefreshToken", () => {
  it("revokes the matching unrevoked token", async () => {
    mockPrisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    await revokeRefreshToken("some-token");
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { token: "some-token", revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      }),
    );
  });

  it("swallows DB errors silently — logout always succeeds from the client's view", async () => {
    mockPrisma.refreshToken.updateMany.mockRejectedValue(new Error("db down"));
    await expect(revokeRefreshToken("some-token")).resolves.toBeUndefined();
  });
});

// ── verifyTwoFactor ──────────────────────────────────────────────────────────

describe("verifyTwoFactor", () => {
  it("returns invalid_token for a malformed tempToken", async () => {
    const result = await verifyTwoFactor({ tempToken: "garbage", code: "123456" });
    expect(result.kind).toBe("invalid_token");
  });

  it("returns not_configured when user has no 2FA secret", async () => {
    const jwt = (await import("jsonwebtoken")).default;
    const tempToken = jwt.sign(
      { sub: "u1", type: "2fa_pending" },
      "test-jwt-secret",
      { expiresIn: "5m" },
    );
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      firstName: "A",
      lastName: "D",
      role: "clientAdmin",
      twoFactorEnabled: false,
      twoFactorSecret: null,
    });
    const result = await verifyTwoFactor({ tempToken, code: "123456" });
    expect(result.kind).toBe("not_configured");
  });

  it("returns invalid_code when TOTP fails", async () => {
    const jwt = (await import("jsonwebtoken")).default;
    const tempToken = jwt.sign(
      { sub: "u1", type: "2fa_pending" },
      "test-jwt-secret",
      { expiresIn: "5m" },
    );
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      firstName: "A",
      lastName: "D",
      role: "clientAdmin",
      twoFactorEnabled: true,
      twoFactorSecret: "real-secret",
    });
    const result = await verifyTwoFactor({ tempToken, code: "999999" });
    expect(result.kind).toBe("invalid_code");
  });

  it("returns ok and emits no trusted-device token when trustDevice is false", async () => {
    const jwt = (await import("jsonwebtoken")).default;
    const tempToken = jwt.sign(
      { sub: "u1", type: "2fa_pending" },
      "test-jwt-secret",
      { expiresIn: "5m" },
    );
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      firstName: "A",
      lastName: "D",
      role: "clientAdmin",
      twoFactorEnabled: true,
      twoFactorSecret: "real-secret",
    });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1" });
    mockPrisma.refreshToken.create.mockResolvedValue({});
    mockPrisma.platformConfig.findUnique.mockResolvedValue({ twoFaTrustDays: 14 });

    const result = await verifyTwoFactor({ tempToken, code: "123456" });
    expect(result.kind).toBe("ok");
    if (result.kind === "ok") {
      expect(result.trustedDeviceToken).toBeNull();
    }
  });

  it("returns ok and creates a trusted-device row when trustDevice is true", async () => {
    const jwt = (await import("jsonwebtoken")).default;
    const tempToken = jwt.sign(
      { sub: "u1", type: "2fa_pending" },
      "test-jwt-secret",
      { expiresIn: "5m" },
    );
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      firstName: "A",
      lastName: "D",
      role: "clientAdmin",
      twoFactorEnabled: true,
      twoFactorSecret: "real-secret",
    });
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1" });
    mockPrisma.refreshToken.create.mockResolvedValue({});
    mockPrisma.trustedDevice.create.mockResolvedValue({});
    mockPrisma.platformConfig.findUnique.mockResolvedValue({ twoFaTrustDays: 21 });

    const result = await verifyTwoFactor({
      tempToken,
      code: "123456",
      trustDevice: true,
      userAgent: "test-agent",
    });
    expect(result.kind).toBe("ok");
    if (result.kind === "ok") {
      expect(result.trustedDeviceToken).toBe("raw-device-token");
      expect(result.trustedDeviceDays).toBe(21);
    }
    expect(mockPrisma.trustedDevice.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "u1",
          userAgent: "test-agent",
        }),
      }),
    );
  });
});

// ── startTwoFactorSetup / verifyTwoFactorSetup ──────────────────────────────

describe("startTwoFactorSetup", () => {
  it("returns null when the user does not exist", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    const result = await startTwoFactorSetup("missing");
    expect(result).toBeNull();
  });

  it("stages the secret with twoFactorEnabled=false", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", email: "a@b.com" });
    mockPrisma.user.update.mockResolvedValue({});

    const result = await startTwoFactorSetup("u1");
    expect(result).toEqual({ qrDataUrl: "data:image/png;base64,xxx", secret: "TOTP_SECRET_BASE32" });
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "u1" },
        data: { twoFactorSecret: "TOTP_SECRET_BASE32", twoFactorEnabled: false },
      }),
    );
  });
});

describe("verifyTwoFactorSetup", () => {
  it("returns not_started when no secret has been staged", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", twoFactorSecret: null });
    expect(await verifyTwoFactorSetup("u1", "123456")).toEqual({ kind: "not_started" });
  });

  it("returns invalid_code when TOTP fails", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", twoFactorSecret: "real-secret" });
    expect(await verifyTwoFactorSetup("u1", "999999")).toEqual({ kind: "invalid_code" });
  });

  it("enables 2FA and returns ok on correct code", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", twoFactorSecret: "real-secret" });
    mockPrisma.user.update.mockResolvedValue({});
    mockPrisma.business.findFirst.mockResolvedValue({ id: "biz-1" });

    const result = await verifyTwoFactorSetup("u1", "123456");
    expect(result).toEqual({ kind: "ok" });
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { twoFactorEnabled: true } }),
    );
  });
});
