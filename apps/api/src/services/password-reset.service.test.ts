import { describe, it, expect, vi, beforeEach } from "vitest";

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.$transaction = vi.fn((fn: any) => fn(self));
  self.user = { findUnique: vi.fn(), update: vi.fn() };
  self.passwordResetToken = {
    findUnique: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  };
  self.refreshToken = { updateMany: vi.fn() };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));

const sendPasswordResetEmail = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("./email.service", () => ({ sendPasswordResetEmail }));

const logAudit = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("./audit.service", () => ({ logAudit }));

const bcryptHash = vi.hoisted(() => vi.fn().mockResolvedValue("new-hash"));
vi.mock("bcryptjs", () => ({ default: { hash: bcryptHash } }));

import {
  requestPasswordReset,
  resetPassword,
  purgeExpiredResetTokens,
  hashResetToken,
  PASSWORD_RESET_TTL_MINUTES,
} from "./password-reset.service";

const USER = { id: "user-1", email: "ana@example.com", firstName: "Ana" };

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
  mockPrisma.passwordResetToken.create.mockResolvedValue({ id: "tok-1" });
  mockPrisma.refreshToken.updateMany.mockResolvedValue({ count: 0 });
  mockPrisma.user.update.mockResolvedValue({});
});

// ── requestPasswordReset ──────────────────────────────────────────────────────

describe("requestPasswordReset", () => {
  it("creates a token and emails a link for a known address", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(USER);

    await requestPasswordReset("ana@example.com");

    expect(mockPrisma.passwordResetToken.create).toHaveBeenCalledTimes(1);
    expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    const sent = sendPasswordResetEmail.mock.calls[0][0];
    expect(sent.to).toBe("ana@example.com");
    expect(sent.ttlMinutes).toBe(PASSWORD_RESET_TTL_MINUTES);
  });

  // The enumeration guard: an unknown address must look exactly like a known
  // one to the caller. Only the absence of an email distinguishes them.
  it("does nothing and does not throw for an unknown address", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(requestPasswordReset("nobody@example.com")).resolves.toBeUndefined();

    expect(mockPrisma.passwordResetToken.create).not.toHaveBeenCalled();
    expect(sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("looks the address up lowercased and trimmed", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(USER);

    await requestPasswordReset("  Ana@Example.COM  ");

    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: "ana@example.com" } })
    );
  });

  it("stores only the hash of the token, never the token itself", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(USER);

    await requestPasswordReset("ana@example.com");

    const stored = mockPrisma.passwordResetToken.create.mock.calls[0][0].data;
    const emailed = sendPasswordResetEmail.mock.calls[0][0].token;
    expect(stored.tokenHash).not.toBe(emailed);
    expect(stored.tokenHash).toBe(hashResetToken(emailed));
    expect(stored.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("invalidates outstanding tokens before issuing a new one", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(USER);

    await requestPasswordReset("ana@example.com");

    expect(mockPrisma.passwordResetToken.updateMany).toHaveBeenCalledWith({
      where: { userId: USER.id, usedAt: null },
      data: { usedAt: expect.any(Date) },
    });
  });

  it("sets the expiry an hour out", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(USER);
    const before = Date.now();

    await requestPasswordReset("ana@example.com");

    const { expiresAt } = mockPrisma.passwordResetToken.create.mock.calls[0][0].data;
    const delta = expiresAt.getTime() - before;
    expect(delta).toBeGreaterThan((PASSWORD_RESET_TTL_MINUTES - 1) * 60 * 1000);
    expect(delta).toBeLessThanOrEqual(PASSWORD_RESET_TTL_MINUTES * 60 * 1000 + 1000);
  });

  // The send is fire-and-forget so a hanging SMTP server cannot hold the
  // request open; a failure must not surface as a 500 that tells the caller
  // the address was real.
  it("resolves even when the email send rejects", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(USER);
    sendPasswordResetEmail.mockRejectedValueOnce(new Error("smtp down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(requestPasswordReset("ana@example.com")).resolves.toBeUndefined();
    await Promise.resolve();

    err.mockRestore();
  });
});

// ── resetPassword ─────────────────────────────────────────────────────────────

describe("resetPassword", () => {
  const future = () => new Date(Date.now() + 10 * 60 * 1000);
  const past = () => new Date(Date.now() - 10 * 60 * 1000);

  it("rewrites the password hash for a valid token", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
      id: "tok-1",
      userId: USER.id,
      expiresAt: future(),
      usedAt: null,
    });

    const result = await resetPassword("raw-token", "a-new-password");

    expect(result).toEqual({ ok: true });
    expect(bcryptHash).toHaveBeenCalledWith("a-new-password", 10);
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: USER.id },
      data: { passwordHash: "new-hash" },
    });
  });

  it("looks the token up by hash, not by its raw value", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue(null);

    await resetPassword("raw-token", "a-new-password");

    expect(mockPrisma.passwordResetToken.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tokenHash: hashResetToken("raw-token") } })
    );
  });

  // A reset is the standard response to a suspected compromise, so the
  // attacker's session has to die with the password.
  it("revokes every live refresh token for the user", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
      id: "tok-1",
      userId: USER.id,
      expiresAt: future(),
      usedAt: null,
    });

    await resetPassword("raw-token", "a-new-password");

    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: USER.id, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it("marks the token used so it cannot be replayed", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
      id: "tok-1",
      userId: USER.id,
      expiresAt: future(),
      usedAt: null,
    });

    await resetPassword("raw-token", "a-new-password");

    expect(mockPrisma.passwordResetToken.updateMany).toHaveBeenCalledWith({
      where: { id: "tok-1", usedAt: null },
      data: { usedAt: expect.any(Date) },
    });
  });

  it("rejects an unknown token", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue(null);

    expect(await resetPassword("nope", "a-new-password")).toEqual({
      ok: false,
      reason: "invalid_token",
    });
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects an expired token", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
      id: "tok-1",
      userId: USER.id,
      expiresAt: past(),
      usedAt: null,
    });

    expect(await resetPassword("raw-token", "a-new-password")).toEqual({
      ok: false,
      reason: "expired_token",
    });
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects a token that was already used", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
      id: "tok-1",
      userId: USER.id,
      expiresAt: future(),
      usedAt: new Date(),
    });

    expect(await resetPassword("raw-token", "a-new-password")).toEqual({
      ok: false,
      reason: "used_token",
    });
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  // Two requests arriving together both read an unused row; the conditional
  // update is what stops the second from also rewriting the password.
  it("fails the loser of a race on the same token", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
      id: "tok-1",
      userId: USER.id,
      expiresAt: future(),
      usedAt: null,
    });
    mockPrisma.passwordResetToken.updateMany.mockResolvedValue({ count: 0 });

    await expect(resetPassword("raw-token", "a-new-password")).rejects.toThrow(
      "TOKEN_ALREADY_CONSUMED"
    );
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });
});

// ── purgeExpiredResetTokens ───────────────────────────────────────────────────

describe("purgeExpiredResetTokens", () => {
  it("deletes tokens that expired over a day ago and reports the count", async () => {
    mockPrisma.passwordResetToken.deleteMany.mockResolvedValue({ count: 7 });

    expect(await purgeExpiredResetTokens()).toBe(7);

    const where = mockPrisma.passwordResetToken.deleteMany.mock.calls[0][0].where;
    const cutoff = where.expiresAt.lt as Date;
    expect(Date.now() - cutoff.getTime()).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000 - 1000);
  });
});
