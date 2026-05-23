import { NextRequest, NextResponse } from 'next/server';
import { getAccessToken } from '@/lib/auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

async function proxyRequest(req: NextRequest, params: { path: string[] }) {
  const token = await getAccessToken();
  if (!token) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } },
      { status: 401 }
    );
  }

  const path = params.path.join('/');
  const url = new URL(`${API_URL}/api/v1/internal/${path}`);

  req.nextUrl.searchParams.forEach((value, key) => {
    url.searchParams.set(key, value);
  });

  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  let body: string | undefined;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    headers['Content-Type'] = 'application/json';
    body = await req.text();
  }

  const apiRes = await fetch(url.toString(), { method: req.method, headers, body });
  let json: unknown;
  try {
    json = await apiRes.json();
  } catch {
    // API returned a non-JSON body (e.g. crash before error handler ran)
    return NextResponse.json(
      { success: false, error: { code: 'UPSTREAM_ERROR', message: 'Unexpected server error' } },
      { status: 502 }
    );
  }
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
