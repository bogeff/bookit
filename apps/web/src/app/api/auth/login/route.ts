import { NextRequest, NextResponse } from "next/server";
import { setAuthCookies } from "@/lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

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

  let apiRes: Response;
  try {
    apiRes = await fetch(`${API_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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

  const data = json.data as { accessToken: string; refreshToken: string };
  await setAuthCookies(data.accessToken, data.refreshToken);

  return NextResponse.json(json);
}
