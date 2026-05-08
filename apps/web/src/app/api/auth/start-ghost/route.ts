import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const GHOST_COOKIE = 'ghost_token';

/**
 * POST /api/auth/start-ghost
 * Body: { token: string }
 *
 * Sets a session-scoped ghost_token cookie that the client proxy
 * will prefer over the regular access_token cookie. This lets an
 * internal admin "login as" a client in a new tab without destroying
 * their own admin session.
 */
export async function POST(req: NextRequest) {
  const { token } = await req.json() as { token?: string };

  if (!token || typeof token !== 'string') {
    return NextResponse.json(
      { success: false, error: { code: 'INVALID_TOKEN', message: 'token is required' } },
      { status: 400 }
    );
  }

  const store = await cookies();
  store.set(GHOST_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    // No maxAge → session cookie; clears when the browser is closed.
    // Admin can also explicitly clear it via /api/auth/exit-ghost.
  });

  return NextResponse.json({ success: true, data: null });
}
