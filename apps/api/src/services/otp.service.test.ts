import { describe, it, expect, vi, beforeEach } from "vitest";

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.bannedPhone = { findUnique: vi.fn() };
  self.otpCode = {
    count: vi.fn(),
    create: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("../services/notification.service", () => ({
  sendSms: vi.fn().mockResolvedValue(undefined),
}));

import { sendOtp, verifyOtp } from "./otp.service";
import bcrypt from "bcryptjs";

beforeEach(() => {
  vi.clearAllMocks();
});

// ── sendOtp ───────────────────────────────────────────────────────────────────

describe("sendOtp", () => {
  it("returns an error for a banned phone number", async () => {
    mockPrisma.bannedPhone.findUnique.mockResolvedValue({ phone: "+38970111222" });
    const result = await sendOtp("+38970111222");
    expect(result.success).toBe(false);
    expect(result.error).toContain("suspended");
  });

  it("does not create an OTP when phone is banned", async () => {
    mockPrisma.bannedPhone.findUnique.mockResolvedValue({ phone: "+38970111222" });
    await sendOtp("+38970111222");
    expect(mockPrisma.otpCode.create).not.toHaveBeenCalled();
  });

  it("returns an error when rate limit is reached", async () => {
    mockPrisma.bannedPhone.findUnique.mockResolvedValue(null);
    mockPrisma.otpCode.count.mockResolvedValue(3); // OTP_MAX_SENDS_PER_PHONE_PER_WINDOW = 3
    const result = await sendOtp("+38970111222");
    expect(result.success).toBe(false);
    expect(result.error).toContain("Too many");
  });

  it("creates an OTP record and returns success", async () => {
    mockPrisma.bannedPhone.findUnique.mockResolvedValue(null);
    mockPrisma.otpCode.count.mockResolvedValue(0);
    mockPrisma.otpCode.create.mockResolvedValue({});
    const result = await sendOtp("+38970111222");
    expect(result.success).toBe(true);
    expect(mockPrisma.otpCode.create).toHaveBeenCalledOnce();
  });

  it("stores a bcrypt hash, not the raw code", async () => {
    mockPrisma.bannedPhone.findUnique.mockResolvedValue(null);
    mockPrisma.otpCode.count.mockResolvedValue(0);
    mockPrisma.otpCode.create.mockResolvedValue({});

    await sendOtp("+38970111222");

    const createArg = mockPrisma.otpCode.create.mock.calls[0][0].data;
    expect(createArg.codeHash).toBeDefined();
    // Hash should start with $2 (bcrypt prefix)
    expect(createArg.codeHash).toMatch(/^\$2/);
  });

  it("still succeeds when rate count is below the limit", async () => {
    mockPrisma.bannedPhone.findUnique.mockResolvedValue(null);
    mockPrisma.otpCode.count.mockResolvedValue(2); // one below limit
    mockPrisma.otpCode.create.mockResolvedValue({});
    const result = await sendOtp("+38970111222");
    expect(result.success).toBe(true);
  });
});

// ── verifyOtp ─────────────────────────────────────────────────────────────────

describe("verifyOtp", () => {
  // The bypass is read once at module load, so each case re-imports the
  // service under the environment it is testing.
  const verifyUnder = async (
    env: { NODE_ENV?: string; OTP_DEV_BYPASS?: string },
    code: string
  ) => {
    const original = { NODE_ENV: process.env.NODE_ENV, OTP_DEV_BYPASS: process.env.OTP_DEV_BYPASS };
    if (env.NODE_ENV === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = env.NODE_ENV;
    if (env.OTP_DEV_BYPASS === undefined) delete process.env.OTP_DEV_BYPASS;
    else process.env.OTP_DEV_BYPASS = env.OTP_DEV_BYPASS;

    vi.resetModules();
    try {
      const { verifyOtp: scopedVerify } = await import("./otp.service");
      return await scopedVerify("+38970111222", code);
    } finally {
      process.env.NODE_ENV = original.NODE_ENV;
      if (original.OTP_DEV_BYPASS === undefined) delete process.env.OTP_DEV_BYPASS;
      else process.env.OTP_DEV_BYPASS = original.OTP_DEV_BYPASS;
      vi.resetModules();
    }
  };

  it("accepts the dev bypass code 000000 when explicitly opted in", async () => {
    const result = await verifyUnder({ NODE_ENV: "development", OTP_DEV_BYPASS: "true" }, "000000");
    expect(result).toBe(true);
    expect(mockPrisma.otpCode.findMany).not.toHaveBeenCalled();
  });

  // FIX-01: the bypass used to be on whenever NODE_ENV !== "production", so a
  // staging or dev deploy left on "development" — and the dev API is
  // internet-facing — accepted "000000" from anyone, for any phone number.
  // Not-production is no longer enough; an environment must ask for it.
  it("rejects 000000 outside production when OTP_DEV_BYPASS is unset", async () => {
    mockPrisma.otpCode.findMany.mockResolvedValue([]);
    const result = await verifyUnder({ NODE_ENV: "development" }, "000000");
    expect(result).toBe(false);
    expect(mockPrisma.otpCode.findMany).toHaveBeenCalled();
  });

  it("rejects 000000 when NODE_ENV is unset entirely", async () => {
    mockPrisma.otpCode.findMany.mockResolvedValue([]);
    const result = await verifyUnder({}, "000000");
    expect(result).toBe(false);
  });

  // The second guard: even an environment that asks for the bypass cannot have
  // it in production.
  it("rejects 000000 in production even with OTP_DEV_BYPASS=true", async () => {
    mockPrisma.otpCode.findMany.mockResolvedValue([]);
    const result = await verifyUnder({ NODE_ENV: "production", OTP_DEV_BYPASS: "true" }, "000000");
    expect(result).toBe(false);
    expect(mockPrisma.otpCode.findMany).toHaveBeenCalled();
  });

  it("only accepts the literal 000000, not any other code, under the bypass", async () => {
    mockPrisma.otpCode.findMany.mockResolvedValue([]);
    const result = await verifyUnder({ NODE_ENV: "development", OTP_DEV_BYPASS: "true" }, "000001");
    expect(result).toBe(false);
  });

  it("returns false when no valid OTPs exist for the phone", async () => {
    mockPrisma.otpCode.findMany.mockResolvedValue([]);
    const result = await verifyOtp("+38970111222", "123456");
    expect(result).toBe(false);
  });

  it("returns true and marks OTP as used when the code matches", async () => {
    const hash = await bcrypt.hash("123456", 4);
    mockPrisma.otpCode.findMany.mockResolvedValue([{ id: "otp-1", codeHash: hash }]);
    mockPrisma.otpCode.update.mockResolvedValue({});

    const result = await verifyOtp("+38970111222", "123456");

    expect(result).toBe(true);
    expect(mockPrisma.otpCode.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "otp-1" },
        data: { used: true },
      })
    );
  });

  it("returns false when the code does not match any stored OTP", async () => {
    const hash = await bcrypt.hash("999999", 4);
    mockPrisma.otpCode.findMany.mockResolvedValue([{ id: "otp-1", codeHash: hash }]);

    const result = await verifyOtp("+38970111222", "123456");

    expect(result).toBe(false);
    expect(mockPrisma.otpCode.update).not.toHaveBeenCalled();
  });

  it("checks multiple stored OTPs and returns true on first match", async () => {
    const hash1 = await bcrypt.hash("111111", 4);
    const hash2 = await bcrypt.hash("222222", 4);
    mockPrisma.otpCode.findMany.mockResolvedValue([
      { id: "otp-1", codeHash: hash1 },
      { id: "otp-2", codeHash: hash2 },
    ]);
    mockPrisma.otpCode.update.mockResolvedValue({});

    const result = await verifyOtp("+38970111222", "222222");

    expect(result).toBe(true);
    expect(mockPrisma.otpCode.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "otp-2" } })
    );
  });

  // Regression: the query filter must exclude used and expired codes. We
  // can't verify the timestamp directly, but we can verify the where clause
  // shape so an accidental refactor that drops the guards trips this test.
  it("queries for unused, non-expired codes only", async () => {
    mockPrisma.otpCode.findMany.mockResolvedValue([]);

    await verifyOtp("+38970111222", "123456");

    const call = mockPrisma.otpCode.findMany.mock.calls[0][0];
    expect(call.where.used).toBe(false);
    expect(call.where.expiresAt).toBeDefined();
    expect(call.where.phone).toBe("+38970111222");
  });

  // Regression: take limit must stay bounded so a phone can't be DoS'd by
  // filling the table.
  it("looks at only the most recent batch of stored codes", async () => {
    mockPrisma.otpCode.findMany.mockResolvedValue([]);
    await verifyOtp("+38970111222", "123456");

    const call = mockPrisma.otpCode.findMany.mock.calls[0][0];
    expect(call.take).toBeLessThanOrEqual(10);
    expect(call.orderBy).toEqual({ createdAt: "desc" });
  });
});
