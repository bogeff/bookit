import rateLimit, { type Options } from "express-rate-limit";
import type { Request } from "express";

// Normalise the request IP into a stable bucket key.
// - IPv4: keep the address as-is.
// - IPv6: collapse to the /64 prefix. Without this an attacker with a single
//   /64 (typical home ISP allocation) could rotate addresses inside it to
//   bypass the per-IP limit.
function ipKey(req: Request): string {
  const raw = req.ip ?? "unknown";
  if (!raw.includes(":")) return raw;
  const parts = raw.split(":");
  // Take the first 4 hextets (= /64). Pad with "" so an abbreviated address
  // still produces a 4-segment key.
  while (parts.length < 4) parts.push("");
  return parts.slice(0, 4).join(":");
}

// Centralised rate-limit configuration. Each limiter is exported as a factory
// so tests can pass deterministic clocks/counters via overrides.
//
// Strategy:
//   - The auth/OTP endpoints are the high-value attack surface (brute force,
//     credential stuffing, SMS bomb). Each gets a tight per-IP+identifier key.
//   - The public booking endpoints are throttled by IP only — slot enumeration
//     and spam attempts to lock slots.
//   - All limiters disable headers we don't need and return a structured JSON
//     error payload that matches the rest of the API.

const ENABLED = process.env.RATE_LIMIT_DISABLED !== "true";

function buildLimiter(opts: Partial<Options> & { keyGenerator?: (req: Request) => string }) {
  return rateLimit({
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => !ENABLED, // disable in tests when needed
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many requests. Please slow down and try again later.",
        },
      });
    },
    ...opts,
  });
}

// ── /auth/login ──────────────────────────────────────────────────────────────
// 10 attempts per 15 minutes per IP + email pair. Combining the two makes
// credential stuffing pivot per-account, while still letting a real user with
// a forgotten password try again from a different network.
export const loginLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === "string" ? req.body.email.toLowerCase() : "anon";
    return `login:${ipKey(req)}:${email}`;
  },
});

// ── /otp/send ────────────────────────────────────────────────────────────────
// SMS costs real money — protect against SMS-bomb abuse. The service-layer
// per-phone rate limit (3 sends per 10 min) handles deliberate abuse against
// one number; this guards against a single IP rotating phone numbers.
// 5 sends per 10 minutes per IP.
export const otpSendLimiter = buildLimiter({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => `otp-send:${ipKey(req)}`,
});

// ── /otp/verify ──────────────────────────────────────────────────────────────
// 20 attempts per 10 minutes per IP+phone. Tight enough to make brute force
// over a 6-digit code (10^6 = 1M permutations) practically impossible,
// generous enough that a clumsy customer doesn't get locked out.
export const otpVerifyLimiter = buildLimiter({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => {
    const phone = typeof req.body?.phone === "string" ? req.body.phone : "anon";
    return `otp-verify:${ipKey(req)}:${phone}`;
  },
});

// ── /bookings, /bookings/deposit ─────────────────────────────────────────────
// 10 bookings per hour per IP. Generous for legitimate use (a family booking
// for multiple members from one network) but stops scripted slot-locking.
export const bookingLimiter = buildLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => `booking:${ipKey(req)}`,
});

// ── /registrations ───────────────────────────────────────────────────────────
// 5 business registrations per IP per day. Real businesses register once;
// anyone hitting the cap is almost certainly spam.
export const registrationLimiter = buildLimiter({
  windowMs: 24 * 60 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => `registration:${ipKey(req)}`,
});

// ── /upload/* ────────────────────────────────────────────────────────────────
// The logo upload is unauthenticated (used during signup before an account
// exists). Cap it per-IP so it can't be used to exhaust storage or as a free
// file host. 20 uploads per 15 minutes is ample for the signup/profile flow.
export const uploadLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => `upload:${ipKey(req)}`,
});

// ── /auth/forgot-password ────────────────────────────────────────────────────
// The endpoint answers identically whether or not the address exists, so it
// cannot be used to enumerate accounts by response — but it can by timing and
// by the emails it generates. 5 per hour per IP+email stops someone mailbombing
// one user, and the IP half stops a sweep across many.
export const forgotPasswordLimiter = buildLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === "string" ? req.body.email.toLowerCase() : "anon";
    return `forgot-password:${ipKey(req)}:${email}`;
  },
});

// ── /auth/reset-password ─────────────────────────────────────────────────────
// The token is 32 random bytes, so brute force is not the threat; this only
// keeps a broken client from hammering the endpoint. 10 per 15 minutes per IP.
export const resetPasswordLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => `reset-password:${ipKey(req)}`,
});
