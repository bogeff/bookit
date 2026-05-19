import jwt from "jsonwebtoken";
import type { JwtPayload } from "@bookit/types";

// In production we refuse to fall back to a development secret — a leaked
// default would let anyone mint valid tokens. Dev/test get safe defaults.
function requireSecret(envName: string, devFallback: string): string {
  const value = process.env[envName];
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${envName} must be set in production`);
  }
  return devFallback;
}

const ACCESS_SECRET = requireSecret("JWT_SECRET", "dev-secret-change-me");
const REFRESH_SECRET = requireSecret("JWT_REFRESH_SECRET", "dev-refresh-secret-change-me");
const ACCESS_EXPIRES = process.env.JWT_EXPIRES_IN ?? "15m";
const REFRESH_EXPIRES = process.env.JWT_REFRESH_EXPIRES_IN ?? "30d";

// Booking tokens (short-lived, issued after OTP) are signed with the same
// access secret. Re-exported so route handlers don't import their own fallback.
export const BOOKING_TOKEN_SECRET = ACCESS_SECRET;

export function signAccessToken(payload: JwtPayload): string {
  return jwt.sign(payload, ACCESS_SECRET, { expiresIn: ACCESS_EXPIRES } as jwt.SignOptions);
}

export function signRefreshToken(userId: string): string {
  return jwt.sign({ sub: userId, type: "refresh" }, REFRESH_SECRET, {
    expiresIn: REFRESH_EXPIRES,
  } as jwt.SignOptions);
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, ACCESS_SECRET) as JwtPayload;
}

export function verifyRefreshToken(token: string): { sub: string } {
  return jwt.verify(token, REFRESH_SECRET) as { sub: string };
}
