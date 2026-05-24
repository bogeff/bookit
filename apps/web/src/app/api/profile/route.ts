import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAccessToken } from "@/lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

async function proxyMe(req: NextRequest) {
  // In ghost mode the impersonated client's token lives in `ghost_token`;
  // prefer it so /profile reflects the client, not the admin.
  const store = await cookies();
  const token = store.get("ghost_token")?.value ?? (await getAccessToken());
  if (!token) {
    return NextResponse.json(
      { success: false, error: { code: "UNAUTHORIZED", message: "Not authenticated" } },
      { status: 401 }
    );
  }

  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  let body: string | undefined;
  if (req.method !== "GET") {
    headers["Content-Type"] = "application/json";
    body = await req.text();
  }

  const apiRes = await fetch(`${API_URL}/api/v1/auth/me`, {
    method: req.method,
    headers,
    body,
  });

  const json = await apiRes.json();
  return NextResponse.json(json, { status: apiRes.status });
}

export async function GET(req: NextRequest) {
  return proxyMe(req);
}

export async function PATCH(req: NextRequest) {
  return proxyMe(req);
}
