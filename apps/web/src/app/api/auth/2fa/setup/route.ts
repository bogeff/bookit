import { NextRequest, NextResponse } from "next/server";
import { getAccessToken } from "@/lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function GET(_req: NextRequest) {
  const token = await getAccessToken();
  if (!token) {
    return NextResponse.json(
      { success: false, error: { code: "UNAUTHORIZED", message: "Not authenticated" } },
      { status: 401 }
    );
  }

  try {
    const apiRes = await fetch(`${API_URL}/api/v1/auth/2fa/setup`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await apiRes.json();
    return NextResponse.json(json, { status: apiRes.status });
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "API_UNAVAILABLE", message: "Unable to reach the API server" } },
      { status: 502 }
    );
  }
}
