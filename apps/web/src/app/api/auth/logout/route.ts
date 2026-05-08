import { NextRequest, NextResponse } from "next/server";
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
  return NextResponse.json({ success: true, data: null });
}
