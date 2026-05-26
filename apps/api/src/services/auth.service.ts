import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../lib/jwt";
import type { JwtPayload, Role } from "@bookit/types";
import {
  generateTotpSetup,
  generateTotpSecret,
  verifyTotpCode,
  generateDeviceToken,
  hashDeviceToken,
} from "../lib/totp";
import { logAudit } from "./audit.service";
import {
  checkAndNotifyOnboardingComplete,
  ensureOnboardingReminder,
} from "./app-notifications.service";

const REFRESH_TOKEN_TTL_DAYS = 30;
const REFRESH_TOKEN_TTL_MS = REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;
const TWO_FA_TEMP_TOKEN_TTL_S = 5 * 60; // 5 minutes
const DEFAULT_TRUSTED_DEVICE_DAYS = 14;
const JWT_SECRET =
  process.env.JWT_SECRET ??
  (process.env.NODE_ENV === "production"
    ? (() => {
        throw new Error("JWT_SECRET must be set in production");
      })()
    : "dev-secret-change-in-production");

// ─────────────────────────────────────────────────────────────────────────────
// Business scope resolution — turns a user id + role into the business they
// can act on. Returns undefined for internal/customer roles or when the user
// has no approved scope yet (e.g. clientAdmin with a still-pending business).
// ─────────────────────────────────────────────────────────────────────────────
export async function resolveBusinessIdForUser(
  userId: string,
  role: Role,
): Promise<string | undefined> {
  if (role === "clientAdmin") {
    const business = await prisma.business.findFirst({
      where: { ownerId: userId, status: "approved" },
      select: { id: true },
    });
    return business?.id;
  }
  if (role === "clientManager") {
    const staffMember = await prisma.staffMember.findFirst({
      where: { userId, isActive: true },
      select: { businessId: true },
    });
    return staffMember?.businessId;
  }
  return undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// Login — orchestrates credentials check, ban gate, 2FA branch, refresh-token
// rotation, and onboarding-reminder side effect.
//
// Returns a tagged union so the route handler can map each outcome to its
// HTTP shape without re-reading the user record.
// ─────────────────────────────────────────────────────────────────────────────

export type LoginResult =
  | { kind: "invalid_credentials" }
  | { kind: "banned" }
  | {
      kind: "two_fa_required";
      tempToken: string;
      trustedDeviceDays: number;
    }
  | {
      kind: "ok";
      accessToken: string;
      refreshToken: string;
      user: SessionUser;
    };

export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  businessId?: string;
}

export async function loginWithPassword(
  email: string,
  password: string,
  trustedDeviceToken: string | undefined,
): Promise<LoginResult> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return { kind: "invalid_credentials" };

  const passwordMatch = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatch) return { kind: "invalid_credentials" };

  const bannedEmail = await prisma.bannedEmail.findUnique({ where: { email } });
  if (bannedEmail) return { kind: "banned" };

  // Internal admins/managers never go through 2FA — it is a client-only feature.
  const isInternalRole = user.role === "internalAdmin" || user.role === "internalManager";

  if (!isInternalRole && user.twoFactorEnabled && user.twoFactorSecret) {
    const isTrusted = await isDeviceTrusted(trustedDeviceToken, user.id);
    if (!isTrusted) {
      const trustedDeviceDays = await loadTrustedDeviceDays();
      const tempToken = jwt.sign(
        { sub: user.id, type: "2fa_pending" },
        JWT_SECRET,
        { expiresIn: TWO_FA_TEMP_TOKEN_TTL_S },
      );
      return { kind: "two_fa_required", tempToken, trustedDeviceDays };
    }
  }

  const session = await buildSession(user);

  // On every clientAdmin login: nudge a missing onboarding-reminder if the
  // business still hasn't completed setup. Fire-and-forget; never blocks
  // the response. The helper is idempotent and self-recovers.
  if (user.role === "clientAdmin" && session.user.businessId) {
    const bizName = await prisma.business.findUnique({
      where: { id: session.user.businessId },
      select: { name: true },
    });
    if (bizName) {
      ensureOnboardingReminder(session.user.businessId, bizName.name).catch(console.error);
    }
  }

  return { kind: "ok", ...session };
}

// ─────────────────────────────────────────────────────────────────────────────
// Refresh — rotates a refresh token. Old token is revoked atomically so a
// stolen token cannot be reused after the legitimate user refreshes.
// ─────────────────────────────────────────────────────────────────────────────

export type RefreshResult =
  | { kind: "invalid_token" }
  | { kind: "ok"; accessToken: string; refreshToken: string };

export async function refreshTokens(refreshToken: string): Promise<RefreshResult> {
  let decoded: { sub: string };
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    return { kind: "invalid_token" };
  }

  const stored = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });
  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    return { kind: "invalid_token" };
  }

  const user = await prisma.user.findUnique({ where: { id: decoded.sub } });
  if (!user) return { kind: "invalid_token" };

  // Rotate: revoke old, issue new pair in one logical step.
  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });

  const businessId = await resolveBusinessIdForUser(user.id, user.role);
  const payload: JwtPayload = {
    sub: user.id,
    role: user.role,
    ...(businessId ? { businessId } : {}),
  };

  const accessToken = signAccessToken(payload);
  const newRefreshToken = signRefreshToken(user.id);
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: newRefreshToken,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    },
  });

  return { kind: "ok", accessToken, refreshToken: newRefreshToken };
}

// ─────────────────────────────────────────────────────────────────────────────
// Logout — best-effort revoke of the supplied refresh token.
// ─────────────────────────────────────────────────────────────────────────────
export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  await prisma.refreshToken
    .updateMany({
      where: { token: refreshToken, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    .catch(() => {
      // Swallow — logout always succeeds from the client's perspective.
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// 2FA verification (post-login). Returns the same shape as a fresh login on
// success, plus an optional trusted-device cookie payload.
// ─────────────────────────────────────────────────────────────────────────────

export type TwoFAVerifyResult =
  | { kind: "invalid_token" }
  | { kind: "not_configured" }
  | { kind: "invalid_code" }
  | {
      kind: "ok";
      accessToken: string;
      refreshToken: string;
      user: SessionUser;
      trustedDeviceToken: string | null;
      trustedDeviceDays: number;
    };

export async function verifyTwoFactor(input: {
  tempToken: string;
  code: string;
  trustDevice?: boolean;
  userAgent?: string;
}): Promise<TwoFAVerifyResult> {
  let decoded: { sub: string; type: string };
  try {
    decoded = jwt.verify(input.tempToken, JWT_SECRET) as { sub: string; type: string };
  } catch {
    return { kind: "invalid_token" };
  }
  if (decoded.type !== "2fa_pending") return { kind: "invalid_token" };

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      twoFactorEnabled: true,
      twoFactorSecret: true,
    },
  });
  if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
    return { kind: "not_configured" };
  }

  if (!verifyTotpCode(input.code, user.twoFactorSecret)) {
    return { kind: "invalid_code" };
  }

  const session = await buildSession(user);

  let trustedDeviceToken: string | null = null;
  const trustedDeviceDays = await loadTrustedDeviceDays();
  if (input.trustDevice) {
    trustedDeviceToken = generateDeviceToken();
    const tokenHash = hashDeviceToken(trustedDeviceToken);
    await prisma.trustedDevice.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + trustedDeviceDays * 24 * 60 * 60 * 1000),
        userAgent: input.userAgent ?? null,
      },
    });
  }

  return { kind: "ok", ...session, trustedDeviceToken, trustedDeviceDays };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2FA setup — first half of enabling: generate a secret, store it as not-yet-
// confirmed, and hand back a QR data URL the client can scan.
// ─────────────────────────────────────────────────────────────────────────────

export async function startTwoFactorSetup(
  userId: string,
): Promise<{ qrDataUrl: string; secret: string } | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true },
  });
  if (!user) return null;

  const secret = generateTotpSecret();
  const setup = await generateTotpSetup(secret, user.email);

  // Stage the secret — enabled stays false until verifyTwoFactorSetup confirms.
  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorSecret: secret, twoFactorEnabled: false },
  });

  return { qrDataUrl: setup.qrDataUrl, secret };
}

export type TwoFASetupVerifyResult =
  | { kind: "not_started" }
  | { kind: "invalid_code" }
  | { kind: "ok" };

export async function verifyTwoFactorSetup(
  userId: string,
  code: string,
): Promise<TwoFASetupVerifyResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, twoFactorSecret: true },
  });
  if (!user?.twoFactorSecret) return { kind: "not_started" };

  if (!verifyTotpCode(code, user.twoFactorSecret)) {
    return { kind: "invalid_code" };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorEnabled: true },
  });

  void logAudit({
    actorId: user.id,
    action: "TWO_FA_ENABLED",
    entityType: "userProfile",
    metadata: {},
  });

  // 2FA being verified can be the final step that completes onboarding.
  const owner = await prisma.business.findFirst({
    where: { ownerId: user.id },
    select: { id: true },
  });
  if (owner) {
    checkAndNotifyOnboardingComplete(owner.id).catch(console.error);
  }

  return { kind: "ok" };
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

async function isDeviceTrusted(
  rawDeviceToken: string | undefined,
  userId: string,
): Promise<boolean> {
  if (!rawDeviceToken) return false;
  const tokenHash = hashDeviceToken(rawDeviceToken);
  const device = await prisma.trustedDevice.findUnique({ where: { tokenHash } });
  if (device && device.userId === userId && device.expiresAt > new Date()) {
    return true;
  }
  if (device) {
    // Expired or wrong user — clean up so the table doesn't grow unbounded.
    await prisma.trustedDevice.delete({ where: { tokenHash } }).catch(() => {});
  }
  return false;
}

async function loadTrustedDeviceDays(): Promise<number> {
  const config = await prisma.platformConfig.findUnique({ where: { id: "singleton" } });
  return config?.twoFaTrustDays ?? DEFAULT_TRUSTED_DEVICE_DAYS;
}

async function buildSession(user: {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
}): Promise<{ accessToken: string; refreshToken: string; user: SessionUser }> {
  const businessId = await resolveBusinessIdForUser(user.id, user.role);
  const payload: JwtPayload = {
    sub: user.id,
    role: user.role,
    ...(businessId ? { businessId } : {}),
  };

  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(user.id);
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: refreshToken,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    },
  });

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      businessId,
    },
  };
}
