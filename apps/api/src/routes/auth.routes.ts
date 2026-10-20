import { Router, type IRouter, type Request } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { asyncHandler } from "../lib/async-handler";
import { authenticate } from "../middleware/auth.middleware";
import {
  loginLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
} from "../middleware/rate-limit.middleware";
import { logAudit } from "../services/audit.service";
import {
  badRequest,
  unauthorized,
  notFound,
  conflict,
  ok,
  noContent,
  parseBody,
  error,
} from "../lib/respond";
import {
  loginWithPassword,
  refreshTokens,
  revokeRefreshToken,
  verifyTwoFactor,
  startTwoFactorSetup,
  verifyTwoFactorSetup,
} from "../services/auth.service";
import {
  requestPasswordReset,
  resetPassword,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
} from "../services/password-reset.service";

export const authRouter: IRouter = Router();

const TRUSTED_DEVICE_COOKIE = "trusted_device";

function getTrustedDeviceCookie(req: Request): string | undefined {
  return req.cookies?.[TRUSTED_DEVICE_COOKIE] as string | undefined;
}

// ── POST /api/v1/auth/login ────────────────────────────────────────────────
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post("/login", loginLimiter, asyncHandler(async (req, res) => {
  const body = parseBody(req.body, loginSchema, res);
  if (!body) return;

  const result = await loginWithPassword(
    body.email,
    body.password,
    getTrustedDeviceCookie(req),
  );

  switch (result.kind) {
    case "invalid_credentials":
      return error(res, 401, "INVALID_CREDENTIALS", "Invalid email or password");
    case "banned":
      return error(res, 403, "ACCOUNT_BANNED", "This account has been suspended");
    case "two_fa_required":
      return ok(res, {
        requires2FA: true,
        tempToken: result.tempToken,
        trustedDeviceDays: result.trustedDeviceDays,
      });
    case "ok":
      return ok(res, {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        user: result.user,
      });
  }
}));

// ── POST /api/v1/auth/forgot-password ──────────────────────────────────────
// Always 200 with the same body. Telling the caller whether the address is
// registered would make this an account-enumeration oracle. → FIX-16
const forgotPasswordSchema = z.object({ email: z.string().email() });

authRouter.post("/forgot-password", forgotPasswordLimiter, asyncHandler(async (req, res) => {
  const body = parseBody(req.body, forgotPasswordSchema, res);
  if (!body) return;

  await requestPasswordReset(body.email);

  return ok(res, {
    message: "If an account exists for that address, a reset link has been sent.",
  });
}));

// ── POST /api/v1/auth/reset-password ───────────────────────────────────────
const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});

authRouter.post("/reset-password", resetPasswordLimiter, asyncHandler(async (req, res) => {
  const body = parseBody(req.body, resetPasswordSchema, res);
  if (!body) return;

  const result = await resetPassword(body.token, body.newPassword);
  if (result.ok) {
    return ok(res, { message: "Password updated. You can now sign in." });
  }

  // Whoever holds a token already knows the account exists, so these can be
  // specific — and the difference decides whether the user requests a new
  // link or just retries.
  switch (result.reason) {
    case "expired_token":
      return error(res, 400, "RESET_TOKEN_EXPIRED", "This reset link has expired. Request a new one.");
    case "used_token":
      return error(res, 400, "RESET_TOKEN_USED", "This reset link has already been used.");
    case "invalid_token":
      return error(res, 400, "RESET_TOKEN_INVALID", "This reset link is not valid.");
  }
}));

// ── POST /api/v1/auth/refresh ──────────────────────────────────────────────
const refreshSchema = z.object({ refreshToken: z.string() });

authRouter.post("/refresh", asyncHandler(async (req, res) => {
  const body = parseBody(req.body, refreshSchema, res);
  if (!body) return;

  const result = await refreshTokens(body.refreshToken);
  if (result.kind === "invalid_token") {
    return error(res, 401, "INVALID_TOKEN", "Invalid or expired refresh token");
  }
  return ok(res, { accessToken: result.accessToken, refreshToken: result.refreshToken });
}));

// ── POST /api/v1/auth/logout ───────────────────────────────────────────────
authRouter.post("/logout", asyncHandler(async (req, res) => {
  const { refreshToken } = req.body as { refreshToken?: string };
  if (refreshToken) await revokeRefreshToken(refreshToken);
  return noContent(res);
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
  if (!user) return notFound(res, "User not found");

  const { twoFactorSecret, ...safe } = user;
  return ok(res, {
    ...safe,
    twoFactorConfigured: twoFactorSecret != null,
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
  if (!existing) return notFound(res, "User not found");

  // Only set it once — the timestamp marks the first completion.
  if (!existing.onboardingCompletedAt) {
    await prisma.user.update({
      where: { id: req.user.sub },
      data: { onboardingCompletedAt: new Date() },
    });
  }
  return noContent(res);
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
  const body = parseBody(req.body, updateMeSchema, res);
  if (!body) return;

  const { firstName, lastName, email, password, avatarChanged } = body;

  const current = await prisma.user.findUnique({
    where: { id: req.user.sub },
    select: { firstName: true, lastName: true, email: true },
  });

  if (email) {
    const existing = await prisma.user.findFirst({ where: { email, NOT: { id: req.user.sub } } });
    if (existing) return conflict(res, "EMAIL_TAKEN", "Email is already in use");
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

  return ok(res, user);
}));

// ── POST /api/v1/auth/verify-2fa ──────────────────────────────────────────
// Called after login when requires2FA=true.
const verify2FASchema = z.object({
  tempToken: z.string(),
  code: z.string().length(6).regex(/^\d{6}$/),
  trustDevice: z.boolean().optional(),
  userAgent: z.string().optional(),
});

authRouter.post("/verify-2fa", asyncHandler(async (req, res) => {
  const body = parseBody(req.body, verify2FASchema, res);
  if (!body) return;

  const result = await verifyTwoFactor(body);
  switch (result.kind) {
    case "invalid_token":
      return error(res, 401, "INVALID_TOKEN", "2FA session expired. Please log in again.");
    case "not_configured":
      return badRequest(res, "2FA is not configured for this account");
    case "invalid_code":
      return error(res, 401, "INVALID_2FA_CODE", "Invalid authentication code");
    case "ok":
      return ok(res, {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        trustedDeviceToken: result.trustedDeviceToken,
        trustedDeviceDays: result.trustedDeviceDays,
        user: result.user,
      });
  }
}));

// ── GET /api/v1/auth/2fa/setup ─────────────────────────────────────────────
authRouter.get("/2fa/setup", authenticate, asyncHandler(async (req, res) => {
  const setup = await startTwoFactorSetup(req.user.sub);
  if (!setup) return notFound(res, "User not found");
  return ok(res, setup);
}));

// ── POST /api/v1/auth/2fa/verify-setup ────────────────────────────────────
const verifySetupSchema = z.object({
  code: z.string().length(6).regex(/^\d{6}$/),
});

authRouter.post("/2fa/verify-setup", authenticate, asyncHandler(async (req, res) => {
  const body = parseBody(req.body, verifySetupSchema, res);
  if (!body) return;

  const result = await verifyTwoFactorSetup(req.user.sub, body.code);
  switch (result.kind) {
    case "not_started":
      return error(res, 400, "SETUP_NOT_STARTED", "Request /2fa/setup first");
    case "invalid_code":
      return error(res, 401, "INVALID_2FA_CODE", "Invalid authentication code");
    case "ok":
      return ok(res, { twoFactorEnabled: true });
  }
}));
