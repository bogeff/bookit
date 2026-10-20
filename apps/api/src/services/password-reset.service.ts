import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";
import { sendPasswordResetEmail } from "./email.service";
import { logAudit } from "./audit.service";

// ─────────────────────────────────────────────────────────────────────────────
// Self-service password reset.
//
// Until now the login modal posted to an endpoint that did not exist, so the
// request 404'd and nobody could reset their own password — only an internal
// admin could, through POST /internal/users/:id/reset-password. → FIX-16
//
// Shape of the flow:
//   1. requestPasswordReset(email)  → always reports success, emails a link
//      only if the address belongs to a real account.
//   2. resetPassword(token, newPassword) → consumes the token, rewrites the
//      hash, and revokes every refresh token the user holds.
//
// Only the SHA-256 of the token is stored. The raw value lives in the email
// link and nowhere else, so a database leak yields nothing replayable.
// ─────────────────────────────────────────────────────────────────────────────

export const PASSWORD_RESET_TTL_MINUTES = 60;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const BCRYPT_ROUNDS = 10;

export function hashResetToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function generateResetToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Start a reset. Resolves to nothing either way — deliberately.
 *
 * Reporting "no account with that email" would turn this endpoint into a
 * membership oracle: anyone could enumerate who has a Calendra account. The
 * caller always answers the same thing, and the only observable difference is
 * whether an email arrives.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalized },
    select: { id: true, email: true, firstName: true },
  });
  if (!user) return;

  // Invalidate any outstanding tokens. Asking again should not leave an older
  // link live — otherwise a reset email forwarded or leaked earlier stays
  // usable for its full hour after the user has already re-requested.
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  const token = generateResetToken();
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashResetToken(token),
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000),
    },
  });

  void logAudit({
    actorId: user.id,
    action: "PASSWORD_RESET_REQUESTED",
    entityType: "user",
    targetId: user.id,
  });

  // Fire-and-forget: a slow SMTP server must not hold the response open, and
  // the caller cannot reveal the outcome anyway.
  void sendPasswordResetEmail({
    to: user.email,
    firstName: user.firstName,
    token,
    ttlMinutes: PASSWORD_RESET_TTL_MINUTES,
  }).catch((err) => {
    console.error("[password-reset] failed to send reset email:", err);
  });
}

export type ResetPasswordResult =
  | { ok: true }
  | { ok: false; reason: "invalid_token" | "expired_token" | "used_token" };

/**
 * Finish a reset.
 *
 * Unlike the request step this one does distinguish its failures: the holder
 * of a token already knows an account exists, so there is nothing left to
 * leak, and "this link has expired" is the difference between a user who
 * retries and one who gives up.
 */
export async function resetPassword(
  token: string,
  newPassword: string
): Promise<ResetPasswordResult> {
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });

  if (!record) return { ok: false, reason: "invalid_token" };
  if (record.usedAt) return { ok: false, reason: "used_token" };
  if (record.expiresAt < new Date()) return { ok: false, reason: "expired_token" };

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    // Mark used before writing the password, and only where it is still
    // unused: two requests racing on the same token cannot both pass this.
    const consumed = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (consumed.count === 0) throw new Error("TOKEN_ALREADY_CONSUMED");

    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });

    // A password reset is the standard response to a suspected compromise, so
    // every existing session has to go with it.
    await tx.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });

  void logAudit({
    actorId: record.userId,
    action: "PASSWORD_RESET_COMPLETED",
    entityType: "user",
    targetId: record.userId,
  });

  return { ok: true };
}

/**
 * Housekeeping: drop tokens that expired more than a day ago. Used ones are
 * kept for that day too so a user who clicks a stale link still gets
 * "already used" rather than "invalid".
 */
export async function purgeExpiredResetTokens(): Promise<number> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const { count } = await prisma.passwordResetToken.deleteMany({
    where: { expiresAt: { lt: cutoff } },
  });
  return count;
}
