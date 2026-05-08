import { NextRequest, NextResponse } from "next/server";
import { setAuthCookies } from "@/lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function POST(req: NextRequest) {
  const body = await req.json();

  const apiRes = await fetch(`${API_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const json = await apiRes.json();

  if (!apiRes.ok || !json.success) {
    return NextResponse.json(json, { status: apiRes.status });
  }

  const { accessToken, refreshToken } = json.data;
  await setAuthCookies(accessToken, refreshToken);

  return NextResponse.json(json);
}
