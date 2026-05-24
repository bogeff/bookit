import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { clearAuthCookies, getRefreshToken } from "@/lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function POST(_req: NextRequest) {
  const refreshToken = await getRefreshToken();

  // Notify API to revoke the refresh token
  if (refreshToken) {
    await fetch(`${API_URL}/api/v1/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    }).catch(() => {});
  }

  await clearAuthCookies();
  // Also drop any lingering impersonation cookie — otherwise it leaks into the
  // next admin login because /api/profile and /api/auth/me prefer ghost_token.
  const store = await cookies();
  store.delete("ghost_token");
  return NextResponse.json({ success: true, data: null });
}
