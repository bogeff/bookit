import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const GHOST_COOKIE = 'ghost_token';

/**
 * POST /api/auth/exit-ghost
 *
 * Clears the ghost_token cookie, restoring the admin's own session
 * for any subsequent requests from this browser.
 */
export async function POST() {
  const store = await cookies();
  store.delete(GHOST_COOKIE);
  return NextResponse.json({ success: true, data: null });
}
