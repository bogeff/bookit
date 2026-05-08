"use server";
import { cookies } from "next/headers";
import type { JwtPayload } from "@bookit/types";

const COOKIE_NAME = "access_token";
const REFRESH_COOKIE = "refresh_token";

// Store tokens in httpOnly cookies after login
export async function setAuthCookies(accessToken: string, refreshToken: string) {
  const store = await cookies();
  store.set(COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 15 * 60, // 15 minutes — matches access token TTL
  });
  store.set(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  });
}

export async function clearAuthCookies() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
  store.delete(REFRESH_COOKIE);
}

export async function getAccessToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(COOKIE_NAME)?.value ?? null;
}

export async function getRefreshToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(REFRESH_COOKIE)?.value ?? null;
}

// Decode JWT payload without verification — for UI rendering only.
// API always enforces auth server-side.
export async function getCurrentUser(): Promise<JwtPayload | null> {
  const token = await getAccessToken();
  if (!token) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf-8")
    );
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    return payload as JwtPayload;
  } catch {
    return null;
  }
}
