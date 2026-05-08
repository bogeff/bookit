import { NextRequest, NextResponse } from "next/server";
import { getAccessToken } from "@/lib/auth";
import { cookies } from "next/headers";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

// Generic proxy: forwards /api/client/* to the backend /api/v1/client/*
// Prefers ghost_token (impersonation) over the regular access_token so that
// an internal admin opening a client tab sees the client's view without
// disturbing their own admin session.
async function proxyRequest(req: NextRequest, params: { path: string[] }) {
  const store = await cookies();
  const token = store.get("ghost_token")?.value ?? (await getAccessToken());
  if (!token) {
    return NextResponse.json(
      { success: false, error: { code: "UNAUTHORIZED", message: "Not authenticated" } },
      { status: 401 }
    );
  }

  const path = params.path.join("/");
  const url = new URL(`${API_URL}/api/v1/client/${path}`);

  // Forward query params
  req.nextUrl.searchParams.forEach((value, key) => {
    url.searchParams.set(key, value);
  });

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  let body: string | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    headers["Content-Type"] = "application/json";
    body = await req.text();
  }

  const apiRes = await fetch(url.toString(), {
    method: req.method,
    headers,
    body,
  });

  const json = await apiRes.json();
  return NextResponse.json(json, { status: apiRes.status });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, await params);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, await params);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, await params);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, await params);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, await params);
}
