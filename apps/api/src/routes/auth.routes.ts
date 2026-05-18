import { Router, type IRouter, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { asyncHandler } from "../lib/async-handler";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../lib/jwt";
import type { JwtPayload } from "@bookit/types";
import { authenticate } from "../middleware/auth.middleware";
import { logAudit } from "../services/audit.service";

export const authRouter: IRouter = Router();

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

  // Build JWT payload — include businessId for client roles
  let businessId: string | undefined;
  if (user.role === "clientAdmin" || user.role === "clientManager") {
    if (user.role === "clientAdmin") {
      const business = await prisma.business.findFirst({
        where: { ownerId: user.id, status: "approved" },
        select: { id: true },
      });
      businessId = business?.id;
    } else {
      // clientManager: find business via StaffMember
      const staffMember = await prisma.staffMember.findFirst({
        where: { userId: user.id, isActive: true },
        select: { businessId: true },
      });
      businessId = staffMember?.businessId;
    }
  }

  const payload: JwtPayload = {
    sub: user.id,
    role: user.role,
    ...(businessId ? { businessId } : {}),
  };

  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(user.id);

  // Persist refresh token
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  await prisma.refreshToken.create({
    data: { userId: user.id, token: refreshToken, expiresAt },
  });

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

  let businessId: string | undefined;
  if (user.role === "clientAdmin") {
    const business = await prisma.business.findFirst({
      where: { ownerId: user.id, status: "approved" },
      select: { id: true },
    });
    businessId = business?.id;
  } else if (user.role === "clientManager") {
    const staffMember = await prisma.staffMember.findFirst({
      where: { userId: user.id, isActive: true },
      select: { businessId: true },
    });
    businessId = staffMember?.businessId;
  }

  const payload: JwtPayload = {
    sub: user.id,
    role: user.role,
    ...(businessId ? { businessId } : {}),
  };

  const newAccessToken = signAccessToken(payload);
  const newRefreshToken = signRefreshToken(user.id);

  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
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
    select: { id: true, email: true, firstName: true, lastName: true, role: true },
  });
  if (!user) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "User not found" } });
    return;
  }
  res.json({ success: true, data: user });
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
    select: { id: true, email: true, firstName: true, lastName: true, role: true },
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
