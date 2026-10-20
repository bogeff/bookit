import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { JwtPayload } from "@bookit/types";

// Lightweight JWT decode (no signature verification — verification happens in the API).
// We only need the payload to make routing decisions.
function decodeJwt(token: string): JwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf-8")
    );
    // Check expiry
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    return payload as JwtPayload;
  } catch {
    return null;
  }
}

// Routes that never require auth
const PUBLIC_PATHS = [
  "/",
  "/login",
  "/register",
  "/forgot-password",
  // The reset link lands here from an email, so the visitor is by definition
  // signed out. Bouncing it to /?login=1 makes the link useless. → FIX-16
  "/reset-password",
  // Same for the cancel link in the reminder SMS. → FEAT-02
  "/cancel",
  "/signup",
  "/book",
  "/privacy",
  "/terms",
  "/cookies",
  "/about",
  "/contact",
  "/_next",
  "/favicon.ico",
  "/api",
];

// Where each role lands after login
const ROLE_HOME: Record<string, string> = {
  internalAdmin: "/internal/dashboard",
  internalManager: "/internal/dashboard",
  clientAdmin: "/client/dashboard",
  clientManager: "/client/schedule",
  user: "/user/bookings",
};

// Which path prefix each role is allowed to enter
const ROLE_PREFIX: Record<string, string> = {
  internalAdmin: "/internal",
  internalManager: "/internal",
  clientAdmin: "/client",
  clientManager: "/client",
  user: "/user",
};

// Paths accessible to any authenticated user regardless of role
const AUTH_SHARED_PATHS = ["/profile"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Allow public paths through
  if (
    pathname === "/" ||
    PUBLIC_PATHS.filter((p) => p !== "/").some((p) => pathname.startsWith(p))
  ) {
    return NextResponse.next();
  }

  const accessToken = req.cookies.get("access_token")?.value;
  const ghostToken = req.cookies.get("ghost_token")?.value;
  const accessPayload = accessToken ? decodeJwt(accessToken) : null;
  const ghostPayload = ghostToken ? decodeJwt(ghostToken) : null;

  // Unauthenticated → open login modal on home
  if (!accessPayload && !ghostPayload) {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    url.searchParams.set("login", "1");
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Shared authenticated paths (e.g. /profile) — any logged-in role can access
  if (AUTH_SHARED_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Allowed prefixes are the union of every role we hold a valid token for.
  // During impersonation both cookies are present: the admin's access_token
  // unlocks /internal, the ghost_token unlocks /client.
  const allowedPrefixes = new Set<string>();
  if (accessPayload) {
    const p = ROLE_PREFIX[accessPayload.role];
    if (p) allowedPrefixes.add(p);
  }
  if (ghostPayload) {
    const p = ROLE_PREFIX[ghostPayload.role];
    if (p) allowedPrefixes.add(p);
  }

  for (const prefix of allowedPrefixes) {
    if (pathname.startsWith(prefix)) return NextResponse.next();
  }

  // Path matches no allowed prefix → send them to their primary home
  const primary = accessPayload ?? ghostPayload!;
  const url = req.nextUrl.clone();
  url.pathname = ROLE_HOME[primary.role] ?? "/login";
  return NextResponse.redirect(url);
}

export const config = {
  // Exclude Next internals, the favicon, and any request whose path ends in a
  // static-asset extension (images, fonts, etc.) — these live in /public and
  // must be served straight through without the auth redirect.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|avif|woff|woff2|ttf|eot|otf|map)$).*)",
  ],
};
