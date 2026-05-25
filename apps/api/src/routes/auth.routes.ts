import { Router, type IRouter, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";
import { asyncHandler } from "../lib/async-handler";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../lib/jwt";
import type { JwtPayload, Role } from "@bookit/types";
import { authenticate } from "../middleware/auth.middleware";
import { logAudit } from "../services/audit.service";
import {
  checkAndNotifyOnboardingComplete,
  ensureOnboardingReminder,
} from "../services/app-notifications.service";
import {
  generateTotpSecret,
  generateTotpSetup,
  verifyTotpCode,
  hashDeviceToken,
  generateDeviceToken,
} from "../lib/totp";

export const authRouter: IRouter = Router();

const REFRESH_TOKEN_TTL_DAYS = 30;
const REFRESH_TOKEN_TTL_MS = REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;
const TWO_FA_TEMP_TOKEN_TTL_S = 5 * 60; // 5 minutes
const JWT_SECRET = process.env.JWT_SECRET ?? "dev-secret-change-in-production";
const TRUSTED_DEVICE_COOKIE = "trusted_device";

// Read a single cookie from the raw Cookie header (no cookie-parser middleware).
function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return undefined;
}

// Look up the business scope for a client-role user. Returns undefined for
// internal/user roles, or when no approved/active scope exists.
async function resolveBusinessIdForUser(userId: string, role: Role): Promise<string | undefined> {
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

// ── POST /api/v1/auth/login ────────────────────────────────────────────────
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post("/login", asyncHandler(async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() },
    });
    return;
  }

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
    });
    return;
  }

  const passwordMatch = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatch) {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
    });
    return;
  }

  // Check if email is banned
  const bannedEmail = await prisma.bannedEmail.findUnique({ where: { email } });
  if (bannedEmail) {
    res.status(403).json({
      success: false,
      error: { code: "ACCOUNT_BANNED", message: "This account has been suspended" },
    });
    return;
  }

  // Internal admins/managers never go through 2FA — it is a client-only feature.
  const isInternalRole = user.role === "internalAdmin" || user.role === "internalManager";

  // If 2FA is enabled, check for a valid trusted device cookie before requiring code
  if (!isInternalRole && user.twoFactorEnabled && user.twoFactorSecret) {
    const rawDeviceToken = readCookie(req, TRUSTED_DEVICE_COOKIE);
    let isTrusted = false;

    if (rawDeviceToken) {
      const tokenHash = hashDeviceToken(rawDeviceToken);
      const device = await prisma.trustedDevice.findUnique({ where: { tokenHash } });
      if (device && device.userId === user.id && device.expiresAt > new Date()) {
        isTrusted = true;
      } else if (device) {
        // Expired or wrong user — clean up
        await prisma.trustedDevice.delete({ where: { tokenHash } }).catch(() => {});
      }
    }

    if (!isTrusted) {
      const config = await prisma.platformConfig.findUnique({ where: { id: "singleton" } });
      const trustedDeviceDays = config?.twoFaTrustDays ?? 14;
      const tempToken = jwt.sign(
        { sub: user.id, type: "2fa_pending" },
        JWT_SECRET,
        { expiresIn: TWO_FA_TEMP_TOKEN_TTL_S }
      );
      res.json({ success: true, data: { requires2FA: true, tempToken, trustedDeviceDays } });
      return;
    }
  }

  // Build JWT payload — include businessId for client roles
  const businessId = await resolveBusinessIdForUser(user.id, user.role);

  const payload: JwtPayload = {
    sub: user.id,
    role: user.role,
    ...(businessId ? { businessId } : {}),
  };

  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(user.id);

  // Persist refresh token
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
  await prisma.refreshToken.create({
    data: { userId: user.id, token: refreshToken, expiresAt },
  });

  // On every clientAdmin login: if onboarding is still incomplete and no
  // ONBOARDING_REMINDER exists for this business yet, fire one. Idempotent —
  // never duplicates and self-recovers if the registration-time notification
  // was lost. Fire-and-forget; the response is not blocked by this.
  if (user.role === "clientAdmin" && businessId) {
    const bizName = await prisma.business.findUnique({
      where: { id: businessId },
      select: { name: true },
    });
    if (bizName) {
      ensureOnboardingReminder(businessId, bizName.name).catch(console.error);
    }
  }

  res.json({
    success: true,
    data: {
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
    },
  });
}));

// ── POST /api/v1/auth/refresh ──────────────────────────────────────────────
const refreshSchema = z.object({ refreshToken: z.string() });

authRouter.post("/refresh", asyncHandler(async (req, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "refreshToken is required" },
    });
    return;
  }

  const { refreshToken } = parsed.data;

  let decoded: { sub: string };
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_TOKEN", message: "Invalid or expired refresh token" },
    });
    return;
  }

  // Look up stored token
  const stored = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });
  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_TOKEN", message: "Refresh token has been revoked or expired" },
    });
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: decoded.sub } });
  if (!user) {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_TOKEN", message: "User not found" },
    });
    return;
  }

  // Rotate: revoke old token, issue new pair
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

  const newAccessToken = signAccessToken(payload);
  const newRefreshToken = signRefreshToken(user.id);

  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
  await prisma.refreshToken.create({
    data: { userId: user.id, token: newRefreshToken, expiresAt },
  });

  res.json({
    success: true,
    data: { accessToken: newAccessToken, refreshToken: newRefreshToken },
  });
}));

// ── POST /api/v1/auth/logout ───────────────────────────────────────────────
authRouter.post("/logout", asyncHandler(async (req, res) => {
  const { refreshToken } = req.body as { refreshToken?: string };
  if (refreshToken) {
    await prisma.refreshToken
      .updateMany({
        where: { token: refreshToken, revokedAt: null },
        data: { revokedAt: new Date() },
      })
      .catch(() => {});
  }
  res.json({ success: true, data: null });
}));

// ── GET /api/v1/auth/me ────────────────────────────────────────────────────
authRouter.get("/me", authenticate, asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.sub },
    select: {
      id: true, email: true, firstName: true, lastName: true, role: true,
      twoFactorEnabled: true, twoFactorSecret: true,
      onboardingCompletedAt: true,
    },
  });
  if (!user) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "User not found" } });
    return;
  }
  const { twoFactorSecret, ...safe } = user;
  res.json({
    success: true,
    data: {
      ...safe,
      twoFactorConfigured: twoFactorSecret != null,
    },
  });
}));

// ── POST /api/v1/auth/me/onboarding-complete ──────────────────────────────
// Persist a "onboarding finished" timestamp on the user so the drawer is
// never shown again — survives localStorage wipes, new devices, etc.
authRouter.post("/me/onboarding-complete", authenticate, asyncHandler(async (req, res) => {
  const existing = await prisma.user.findUnique({
    where: { id: req.user.sub },
    select: { onboardingCompletedAt: true },
  });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "User not found" } });
    return;
  }
  // Only set it once — the timestamp marks the first completion.
  if (!existing.onboardingCompletedAt) {
    await prisma.user.update({
      where: { id: req.user.sub },
      data: { onboardingCompletedAt: new Date() },
    });
  }
  res.json({ success: true, data: null });
}));

// ── PATCH /api/v1/auth/me ──────────────────────────────────────────────────
const updateMeSchema = z.object({
  firstName: z.string().min(1).max(50).optional(),
  lastName: z.string().min(1).max(50).optional(),
  email: z.string().email().optional(),
  password: z.string().min(8).optional(),
  avatarChanged: z.boolean().optional(),
});

authRouter.patch("/me", authenticate, asyncHandler(async (req, res) => {
  const parsed = updateMeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() },
    });
    return;
  }

  const { firstName, lastName, email, password, avatarChanged } = parsed.data;

  const current = await prisma.user.findUnique({
    where: { id: req.user.sub },
    select: { firstName: true, lastName: true, email: true },
  });

  if (email) {
    const existing = await prisma.user.findFirst({ where: { email, NOT: { id: req.user.sub } } });
    if (existing) {
      res.status(409).json({ success: false, error: { code: "EMAIL_TAKEN", message: "Email is already in use" } });
      return;
    }
  }

  const data: Record<string, unknown> = {};
  if (firstName) data.firstName = firstName;
  if (lastName) data.lastName = lastName;
  if (email) data.email = email;
  if (password) data.passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.update({
    where: { id: req.user.sub },
    data,
    select: { id: true, email: true, firstName: true, lastName: true, role: true, twoFactorEnabled: true },
  });

  if (current) {
    const changes: Record<string, { from: string; to: string }> = {};
    if (firstName && firstName !== current.firstName) changes.firstName = { from: current.firstName, to: firstName };
    if (lastName && lastName !== current.lastName) changes.lastName = { from: current.lastName, to: lastName };
    if (email && email !== current.email) changes.email = { from: current.email, to: email };
    if (password) changes.password = { from: "***", to: "***" };

    if (Object.keys(changes).length > 0) {
      void logAudit({
        actorId: req.user.sub,
        action: "USER_PROFILE_UPDATED",
        entityType: "userProfile",
        businessId: req.user.businessId ?? null,
        metadata: { changes },
      });
    }
  }

  if (avatarChanged) {
    void logAudit({
      actorId: req.user.sub,
      action: "USER_AVATAR_UPDATED",
      entityType: "userProfile",
      businessId: req.user.businessId ?? null,
      metadata: {},
    });
  }

  res.json({ success: true, data: user });
}));

// ── POST /api/v1/auth/verify-2fa ──────────────────────────────────────────
// Called after login when requires2FA=true. Verifies the TOTP code and
// optionally records a trusted device.
const verify2FASchema = z.object({
  tempToken: z.string(),
  code: z.string().length(6).regex(/^\d{6}$/),
  trustDevice: z.boolean().optional(),
  userAgent: z.string().optional(),
});

authRouter.post("/verify-2fa", asyncHandler(async (req, res) => {
  const parsed = verify2FASchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() },
    });
    return;
  }

  const { tempToken, code, trustDevice, userAgent } = parsed.data;

  let decoded: { sub: string; type: string };
  try {
    decoded = jwt.verify(tempToken, JWT_SECRET) as { sub: string; type: string };
  } catch {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_TOKEN", message: "2FA session expired. Please log in again." },
    });
    return;
  }

  if (decoded.type !== "2fa_pending") {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_TOKEN", message: "Invalid 2FA token" },
    });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: { id: true, email: true, firstName: true, lastName: true, role: true, twoFactorEnabled: true, twoFactorSecret: true },
  });

  if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
    res.status(400).json({
      success: false,
      error: { code: "TWO_FA_NOT_CONFIGURED", message: "2FA is not configured for this account" },
    });
    return;
  }

  const valid = verifyTotpCode(code, user.twoFactorSecret);
  if (!valid) {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_2FA_CODE", message: "Invalid authentication code" },
    });
    return;
  }

  const businessId = await resolveBusinessIdForUser(user.id, user.role);
  const payload: JwtPayload = {
    sub: user.id,
    role: user.role,
    ...(businessId ? { businessId } : {}),
  };

  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(user.id);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
  await prisma.refreshToken.create({
    data: { userId: user.id, token: refreshToken, expiresAt },
  });

  let trustedDeviceToken: string | null = null;
  let trustedDeviceDays = 14;

  if (trustDevice) {
    const config = await prisma.platformConfig.findUnique({ where: { id: "singleton" } });
    trustedDeviceDays = config?.twoFaTrustDays ?? 14;
    trustedDeviceToken = generateDeviceToken();
    const tokenHash = hashDeviceToken(trustedDeviceToken);
    const deviceExpiresAt = new Date(Date.now() + trustedDeviceDays * 24 * 60 * 60 * 1000);
    await prisma.trustedDevice.create({
      data: { userId: user.id, tokenHash, expiresAt: deviceExpiresAt, userAgent: userAgent ?? null },
    });
  }

  res.json({
    success: true,
    data: {
      accessToken,
      refreshToken,
      trustedDeviceToken,
      trustedDeviceDays,
      user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, businessId },
    },
  });
}));

// ── GET /api/v1/auth/2fa/setup ─────────────────────────────────────────────
authRouter.get("/2fa/setup", authenticate, asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.sub },
    select: { id: true, email: true },
  });
  if (!user) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "User not found" } });
    return;
  }

  const secret = generateTotpSecret();
  const { qrDataUrl } = await generateTotpSetup(secret, user.email);

  // Stage the secret — enabled stays false until verify-setup confirms
  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorSecret: secret, twoFactorEnabled: false },
  });

  res.json({ success: true, data: { qrDataUrl, secret } });
}));

// ── POST /api/v1/auth/2fa/verify-setup ────────────────────────────────────
const verifySetupSchema = z.object({
  code: z.string().length(6).regex(/^\d{6}$/),
});

authRouter.post("/2fa/verify-setup", authenticate, asyncHandler(async (req, res) => {
  const parsed = verifySetupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request body", details: parsed.error.flatten() },
    });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: req.user.sub },
    select: { id: true, twoFactorSecret: true },
  });

  if (!user?.twoFactorSecret) {
    res.status(400).json({
      success: false,
      error: { code: "SETUP_NOT_STARTED", message: "Request /2fa/setup first" },
    });
    return;
  }

  if (!verifyTotpCode(parsed.data.code, user.twoFactorSecret)) {
    res.status(401).json({
      success: false,
      error: { code: "INVALID_2FA_CODE", message: "Invalid authentication code" },
    });
    return;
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
  // Look up the user's business (clientAdmin) and fire the check.
  const owner = await prisma.business.findFirst({
    where: { ownerId: user.id },
    select: { id: true },
  });
  if (owner) {
    checkAndNotifyOnboardingComplete(owner.id).catch(console.error);
  }

  res.json({ success: true, data: { twoFactorEnabled: true } });
}));
