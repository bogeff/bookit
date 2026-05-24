import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAccessToken } from "@/lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function GET() {
  // Prefer the ghost_token when impersonating so /auth/me describes the
  // impersonated client (used by the onboarding drawer + 2FA state).
  const store = await cookies();
  const token = store.get("ghost_token")?.value ?? (await getAccessToken());
  if (!token) {
    return NextResponse.json(
      { success: false, error: { code: "UNAUTHORIZED" } },
      { status: 401 },
    );
  }

  try {
    const apiRes = await fetch(`${API_URL}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await apiRes.json();
    return NextResponse.json(json, { status: apiRes.status });
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "API_UNAVAILABLE" } },
      { status: 502 },
    );
  }
}
