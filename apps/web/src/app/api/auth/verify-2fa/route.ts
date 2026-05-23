import { NextRequest, NextResponse } from "next/server";
import { setAuthCookies } from "@/lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const TRUSTED_DEVICE_COOKIE = "trusted_device";

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "INVALID_BODY", message: "Invalid request body" } },
      { status: 400 }
    );
  }

  // Forward the trusted_device cookie from the browser to the backend
  const existingDeviceCookie = req.cookies.get(TRUSTED_DEVICE_COOKIE)?.value;

  let apiRes: Response;
  try {
    apiRes = await fetch(`${API_URL}/api/v1/auth/verify-2fa`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(existingDeviceCookie ? { Cookie: `${TRUSTED_DEVICE_COOKIE}=${existingDeviceCookie}` } : {}),
      },
      body: JSON.stringify({ ...body, userAgent: req.headers.get("user-agent") ?? undefined }),
    });
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "API_UNAVAILABLE", message: "Unable to reach the API server" } },
      { status: 502 }
    );
  }

  let json: Record<string, unknown>;
  try {
    json = await apiRes.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "API_ERROR", message: "Invalid response from API server" } },
      { status: 502 }
    );
  }

  if (!apiRes.ok || !json.success) {
    return NextResponse.json(json, { status: apiRes.status });
  }

  const data = json.data as {
    accessToken: string;
    refreshToken: string;
    trustedDeviceToken?: string | null;
    trustedDeviceDays?: number;
  };

  await setAuthCookies(data.accessToken, data.refreshToken);

  const response = NextResponse.json(json);

  // Set trusted device cookie if the server returned one
  if (data.trustedDeviceToken) {
    const days = data.trustedDeviceDays ?? 14;
    response.cookies.set(TRUSTED_DEVICE_COOKIE, data.trustedDeviceToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: days * 24 * 60 * 60,
      path: "/",
    });
  }

  return response;
}
