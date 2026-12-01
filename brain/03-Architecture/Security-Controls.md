---
title: Security Controls
type: architecture
status: active
created: 2026-07-27
updated: 2026-12-01
tags: [security, api]
source:
  - apps/api/src/middleware/rate-limit.middleware.ts
  - apps/api/src/lib/ssrf.ts
  - apps/api/src/routes/upload.routes.ts
  - apps/api/src/app.ts
related:
  - "[[Multi-Tenancy]]"
  - "[[Authentication-and-2FA]]"
  - "[[Audit-Logging]]"
---

# Security Controls

> Every deliberate hardening measure in the API, and why it exists.
> Most of this landed in the June 2026 security pass.

## Rate limiting

`apps/api/src/middleware/rate-limit.middleware.ts` — `express-rate-limit`, per-endpoint factories.

| Limiter | Key | Limit | Protects against |
|---|---|---|---|
| `loginLimiter` | IP + email | 10 / 15 min | Credential stuffing |
| `forgotPasswordLimiter` | IP + email | 5 / hour | Mailbombing one address; the IP half catches a sweep across many |
| `resetPasswordLimiter` | IP | 10 / 15 min | Not brute force — the token is 32 random bytes — just a broken client hammering |
| `otpSendLimiter` | IP | 5 / 10 min | SMS bombing (costs real money) |
| `otpVerifyLimiter` | IP + phone | 20 / 10 min | Brute-forcing a 6-digit code |
| `bookingLimiter` | IP | 10 / hour | Scripted slot-locking |
| `registrationLimiter` | IP | 5 / day | Spam applications |
| `uploadLimiter` | IP | 20 / 15 min | Storage exhaustion / free file hosting |
| `cancelBookingLimiter` | IP | 20 / 15 min | Not brute force — the token is 6 random bytes (48 bits) — but unbounded *attempts* against a token obtained elsewhere, and an unthrottled indexed lookup holding a scale-to-zero database awake (the IMP-37 shape on another path) |

> **Every state-changing public route now has a limiter.** `cancelBookingLimiter` was added
> 2026-11-28 (IMP-40); until then `DELETE /public/bookings/:token` was the only one without, which
> is the kind of gap that is invisible unless the list is read as a set rather than per-endpoint.
> → [[2026-11-28-rate-limit-the-self-cancel-endpoint]]

### The IPv6 `/64` collapse

```ts
function ipKey(req) {
  const raw = req.ip ?? "unknown";
  if (!raw.includes(":")) return raw;      // IPv4 as-is
  const parts = raw.split(":");
  while (parts.length < 4) parts.push("");
  return parts.slice(0, 4).join(":");      // first 4 hextets = /64
}
```

A typical home ISP hands out a whole `/64` to one customer. Keying by full IPv6 address would let
an attacker rotate trivially inside their own allocation and bypass every limit. Collapsing to
the `/64` prefix makes the bucket match the actual subscriber.

Composite keys (IP **+** email, IP **+** phone) make credential stuffing pivot per-account rather
than getting a flat budget per IP.

`RATE_LIMIT_DISABLED=true` bypasses all limiters — **tests only**.

## `trust proxy: 1`

```ts
app.set("trust proxy", 1);
```

Behind Railway/Vercel the real client IP is in `X-Forwarded-For`. Limited to **one hop**: only
the immediate proxy is trusted. Trusting the whole chain would let an attacker prepend a forged
IP and defeat every rate limit above.

## SSRF guard

`apps/api/src/lib/ssrf.ts` — protects `POST /client/business/calendar-sync`, where a tenant
supplies an arbitrary URL for the server to fetch.

**The threat.** Without a guard, a tenant makes the server fetch `http://169.254.169.254/` (cloud
metadata — credentials), `http://localhost:9200` (internal admin panels), or any private-network
service.

**The defence** — `safeFetchText()`:

1. **Scheme allow-list** — `http:` and `https:` only. Blocks `file:`, `gopher:`, `ftp:`.
2. **DNS resolution + address check** — resolves **all** addresses for the hostname and rejects
   if *any* is blocked. Because an IP literal resolves to itself, this catches both
   `http://169.254.169.254` and a DNS name pointing there.
3. **`redirect: "error"`** — a redirect could point at an internal host *after* the check passed.
4. **5-second timeout** via `AbortController`.
5. **1 MB response cap**, enforced while streaming so a huge response cannot exhaust memory.

Blocked ranges:

| IPv4 | IPv6 |
|---|---|
| `0.0.0.0/8` this-host | `::` unspecified |
| `10.0.0.0/8` private | `::1` loopback |
| `127.0.0.0/8` loopback | `fe80::/10` link-local |
| `169.254.0.0/16` **link-local / cloud metadata** | `fc00::/7` unique-local |
| `172.16.0.0/12` private | `ff00::/8` multicast |
| `192.168.0.0/16` private | `::ffff:a.b.c.d` → validated as IPv4 |
| `100.64.0.0/10` CGNAT | |
| `224.0.0.0/4` + `240.0.0.0/4` | |

An unparseable address is treated as **blocked** — fail closed.

**Documented limitation.** TOCTOU DNS rebinding (host resolves public at check time, private at
fetch time) is out of scope. It is a far higher bar; the address check stops the overwhelming
majority of practical SSRF.

## Upload hardening

`apps/api/src/routes/upload.routes.ts`:

| Control | Detail |
|---|---|
| **Extension from MIME, never from filename** | A `MIME_EXT` map derives the stored extension |
| MIME allow-list | JPEG, PNG, WebP, GIF only |
| Size cap | 2 MB, enforced by multer |
| Memory storage | File is inspected before it touches disk |
| Random filename | `randomUUID()` — no user-controlled path component |
| Rate limit | 20 / 15 min per IP |

**Why the extension rule matters.** Trusting `originalname` would let a caller upload a real PNG
named `x.html`. Served from local disk through `express.static`, it would get a `text/html`
content-type — turning the upload endpoint into stored XSS and a free file host.

The endpoint is deliberately **unauthenticated**: logos are uploaded during signup, before an
account exists. The rate limit is what stands in for auth.

## Secrets

`apps/api/src/lib/jwt.ts`:

```ts
function requireSecret(envName, devFallback) {
  const value = process.env[envName];
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${envName} must be set in production`);
  }
  return devFallback;
}
```

Production **refuses to start** without `JWT_SECRET` and `JWT_REFRESH_SECRET`. A leaked default
would let anyone mint valid tokens, so failing loudly at boot beats running insecurely.

## Headers and transport

`helmet()` with defaults: `X-Content-Type-Options`, `X-Frame-Options: DENY`, HSTS,
`Referrer-Policy: no-referrer`, and more. `crossOriginResourcePolicy` is relaxed to
`cross-origin` so uploaded logos load from the web origin.

CSP is left to the web app — this API serves JSON and static uploads only.

CORS allows an exact list of origins (`CORS_ORIGIN`, comma-separated, no wildcards or patterns) with credentials — see `apps/api/src/lib/cors.ts`. JSON bodies are capped
at 1 MB.

## Authorisation defence-in-depth

Guards duplicated deliberately, so a refactor cannot silently remove one:

| Rule | Layer 1 | Layer 2 |
|---|---|---|
| Only `internalAdmin` impersonates | Route `requireRole` | Re-check inside `impersonateUser()` |
| Staff belongs to the business | Route validation | Re-check inside `createBooking()` |
| Tenant scope | `tenantGuard` | `businessId` filter in every query |
| No internal password reset by managers | — | Explicit role check in the handler |

→ [[Multi-Tenancy]] · [[Impersonation-Ghost-Mode]] · [[Authentication-and-2FA]]

## Other measures

- **Passwords**: bcrypt cost 10. **OTP codes**: bcrypt-hashed. **Device tokens**: SHA-256 hashed.
- **CSPRNG** — `crypto.randomInt` for OTP codes, `crypto.randomBytes` for booking tokens,
  `randomUUID` for filenames. Never `Math.random`.
- **Cookies** — `httpOnly`, `sameSite: lax`, `secure` in production. Ghost tokens are session
  cookies with no `maxAge`.
- **Error handler never leaks internals** — logs the real error, returns generic `INTERNAL_ERROR`.
- **404 over 403 for foreign resources** — tenant-scoped lookups return "not found", so a caller
  cannot probe for the existence of another tenant's data.

## Test coverage

`apps/api/src/integration/security.integration.test.ts` — HTTP-level tests covering cross-tenant
access, role escalation, and rate limiting. Unit tests: `ssrf.test.ts`,
`rate-limit.middleware.test.ts`, `impersonation.service.test.ts`.

## Known gaps

- **No CSRF tokens.** Mitigated by `sameSite: lax` plus `Authorization`-header auth on the API,
  but the Next.js proxy routes accept cookie-authenticated POSTs.
- **No account lockout** — rate limiting only.
- **No email verification** — `isVerified` means admin-approved.
- **Audit entries are deletable** by `internalAdmin`. → [[Audit-Logging]]
- **In-memory rate limiting** — counters reset on restart and are per-instance, so horizontal
  scaling weakens every limit. A shared store (Redis) is needed before scaling out.
- **Dev OTP bypass** (`000000`) is now **opt-in** — it needs `OTP_DEV_BYPASS=true` *and* a
  non-production `NODE_ENV`, and warns at boot when on. It used to be on for any environment
  that was not explicitly production, which included the internet-facing dev API.
  → [[OTP-Verification]], [[2026-10-20-security-otp-admin-email-booking-switch]]
- **A demo OTP may be switched on in production**, and this is deliberate. `DEMO_OTP_CODE` plus
  `DEMO_OTP_PHONES` make a fixed code verify **only** the numbers on an explicit allowlist. It is
  not gated on `NODE_ENV`, because the allowlist is the control rather than the code: knowing the
  code cannot verify an unlisted number, so no real customer's phone can be claimed with it. Both
  variables are required and every misconfiguration fails closed. The residual weakness is
  **operational, not cryptographic** — somebody has to remember to unset it, and the boot warning
  is the only reminder. → [[ADR-0012-Allowlisted-Demo-OTP]], [[OTP-Verification]]
- **Dev still holds publicly known admin passwords** until it is re-seeded, and is
  internet-facing. The *code* no longer plants them: since 2026-10-20 `seed.ts` takes
  `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`/`SEED_PASSWORD` with no fallback, and refuses any
  non-localhost `DATABASE_URL` without `SEED_ALLOW_REMOTE=yes`. But the accounts already on the
  dev branch were created by the old seed, so the old passwords keep working there until the
  branch is re-seeded per [[Environment-Setup-Runbook]] A3. The old values remain in git history
  permanently. → FIX-19 (done), [[2026-10-20-seed-carries-no-passwords]]
- **Production carried a git-history admin password for six months.** `admin@bookit.mk` was
  created on the production branch `2026-04-12T16:28:54Z` — four minutes after the Neon
  project — by a hand-run seed, before CI existed. Its password was committed to the repo, so
  anyone with repo access held a live production `internalAdmin` login until 2026-10-20, when
  the row was re-pointed to the owner's address with a new password. **Two residuals:** the old
  password is in git history permanently, and refresh tokens issued under it stay valid until
  they expire — `create-admin.ts` does not revoke them. → FIX-23 (done),
  [[2026-10-20-seed-carries-no-passwords]]
- **Local `.env` files point at the production database.** → [[Backlog]] FIX-20

## Related

[[Multi-Tenancy]] · [[Authentication-and-2FA]] · [[Audit-Logging]] · [[API-Surface]]
