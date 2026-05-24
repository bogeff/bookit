import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { setAuthCookies } from "@/lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const TRUSTED_DEVICE_COOKIE = "trusted_device";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "INVALID_BODY", message: "Invalid request body" } },
      { status: 400 },
    );
  }

  // Forward the trusted_device cookie so the API can skip 2FA on a trusted device.
  const deviceCookie = req.cookies.get(TRUSTED_DEVICE_COOKIE)?.value;

  let apiRes: Response;
  try {
    apiRes = await fetch(`${API_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(deviceCookie ? { Cookie: `${TRUSTED_DEVICE_COOKIE}=${deviceCookie}` } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "API_UNAVAILABLE", message: "Unable to reach the API server" } },
      { status: 502 },
    );
  }

  let json: Record<string, unknown>;
  try {
    json = await apiRes.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "API_ERROR", message: "Invalid response from API server" } },
      { status: 502 },
    );
  }

  if (!apiRes.ok || !json.success) {
    return NextResponse.json(json, { status: apiRes.status });
  }

  // Only set auth cookies when actual tokens are present.
  // When requires2FA is true there are no tokens yet — they arrive after verify-2fa.
  const data = json.data as Record<string, unknown>;
  if (typeof data.accessToken === 'string' && typeof data.refreshToken === 'string') {
    await setAuthCookies(data.accessToken, data.refreshToken);
    // Drop any stale ghost_token from a previous impersonation session —
    // otherwise /api/profile + /api/auth/me would still prefer it and show
    // the old impersonated client.
    const store = await cookies();
    store.delete("ghost_token");
  }

  return NextResponse.json(json);
}
