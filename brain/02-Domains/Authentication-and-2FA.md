---
title: Authentication and 2FA
type: domain
status: active
created: 2026-07-27
updated: 2026-10-20
tags: [auth, security, api]
source:
  - apps/api/src/services/auth.service.ts
  - apps/api/src/lib/jwt.ts
  - apps/api/src/lib/totp.ts
  - apps/api/src/routes/auth.routes.ts
  - apps/api/src/services/password-reset.service.ts
  - apps/web/src/components/LoginModal.tsx
related:
  - "[[Roles-and-Permissions]]"
  - "[[Multi-Tenancy]]"
  - "[[Security-Controls]]"
---

# Authentication and 2FA

> Email + password login issuing a JWT pair, with optional TOTP two-factor for business users
> and a trusted-device escape hatch.

## Rules

1. **Two tokens.** A short-lived access token (15 min) and a long-lived refresh token (30 days).
2. **Refresh tokens rotate.** Using one revokes it and issues a new pair — a stolen token stops
   working as soon as the real user refreshes.
3. **Internal roles never see 2FA.** It is a client-only feature, by product decision.
4. **Production refuses dev secrets.** Missing `JWT_SECRET` in production throws at startup.
5. **Business scope is derived server-side** and embedded in the access token.
   → [[Multi-Tenancy]]
6. **Banned emails cannot log in**, checked after the password so a ban does not leak account
   existence to a wrong-password attempt.
7. **Password reset revokes all sessions.**

## Login

```mermaid
flowchart TD
    A["POST /auth/login"] --> B[Find user by email]
    B -- none --> C[401 invalid_credentials]
    B --> D["bcrypt.compare"]
    D -- mismatch --> C
    D -- match --> E{Email banned?}
    E -- yes --> F[403 ACCOUNT_BANNED]
    E -- no --> G{Internal role?}
    G -- yes --> J[Build session]
    G -- no --> H{2FA enabled?}
    H -- no --> J
    H -- yes --> I{Device trusted?}
    I -- yes --> J
    I -- no --> K["200 + requires2FA, tempToken (5 min)"]
    J --> L[Access + refresh tokens, user payload]
    L --> M[clientAdmin? → ensureOnboardingReminder]
```

`loginWithPassword()` returns a **tagged union** — `invalid_credentials` | `banned` |
`two_fa_required` | `ok` — so the route maps outcomes to HTTP shapes without re-reading the user.

### In the browser

Sign-in happens in `LoginModal`, mounted once in the root layout and opened from anywhere with
`useLoginModal().open()`. It has three steps — `form`, `2fa`, `forgot`. `open("forgot")` or
`?forgot=1` starts on the third.

While a request is in flight the close button is hidden and Escape and backdrop clicks are
ignored, so a 2FA verification cannot be abandoned half-way. The 2FA step submits by itself when
the sixth digit lands, whether typed or pasted.

### Token contents

**Access token** (15 min, `JWT_SECRET`):

```ts
{ sub: userId, role: Role, businessId?: string,
  impersonating?: true, originalAdminId?: string }
```

**Refresh token** (30 days, `JWT_REFRESH_SECRET`):

```ts
{ sub: userId, type: "refresh" }
```

Refresh tokens are also persisted in the `refresh_tokens` table with `expiresAt` and `revokedAt`,
so revocation is real and not merely a matter of waiting for expiry.

## Refresh rotation

`POST /auth/refresh`:

1. Verify the signature.
2. Look the token up in the DB — reject if missing, revoked, or expired.
3. Confirm the user still exists.
4. **Revoke the old row.**
5. Re-resolve `businessId` (so approval status changes take effect) and issue a new pair.

Because scope is recomputed here, a business approved five minutes ago gains portal access at the
next refresh without a re-login.

## Two-factor (TOTP)

### Enrolment

```mermaid
sequenceDiagram
    participant U as User
    participant A as API
    U->>A: GET /auth/2fa/setup
    A->>A: generateTotpSecret()
    A->>A: Store secret, twoFactorEnabled = false
    A-->>U: QR data URL + secret
    U->>U: Scan in authenticator app
    U->>A: POST /auth/2fa/verify-setup { code }
    A->>A: verifyTotpCode
    A->>A: twoFactorEnabled = true
    A->>A: audit TWO_FA_ENABLED
    A->>A: checkAndNotifyOnboardingComplete
```

The secret is written **before** confirmation, with `enabled: false`. This is why the
[[Onboarding]] criterion checks `twoFactorSecret != null` — starting setup already counts.

### Verification at login

`POST /auth/verify-2fa` with the `tempToken` from login (a JWT of `type: "2fa_pending"`, 5-minute
life) plus the 6-digit code. Returns the same shape as a successful login.

### Trusted devices

Opting in with `trustDevice: true` creates a `TrustedDevice`:

- A random token is generated; **only its SHA-256 hash is stored**.
- The raw token goes to the browser as the `trusted_device` cookie.
- Lifetime comes from `PlatformConfig.twoFaTrustDays` (default **14**).

On subsequent logins `isDeviceTrusted()` hashes the cookie, looks it up, and checks both owner
and expiry. Expired or mismatched rows are **deleted on sight**, so the table self-cleans.

## Admin controls

| Endpoint | Role | Purpose |
|---|---|---|
| `PATCH /internal/registrations/:id/2fa` | `internalAdmin` | Toggle a business's 2FA |
| `POST /internal/registrations/:id/2fa/reset` | `internalAdmin` | Clear a lost authenticator |
| `GET/PATCH /internal/config/platform` | `internalAdmin` | Set `twoFaTrustDays` |
| `POST /internal/users/:userId/reset-password` | see below | Reset a password |

**Password reset escalation guard** — an `internalManager` may reset a *client* user's password
but **not** an internal one. Without this, a manager could reset an admin's password and seize
the account:

```ts
const targetIsInternal = user.role === "internalAdmin" || user.role === "internalManager";
if (targetIsInternal && req.user.role !== "internalAdmin") return 403;
```

Every reset also revokes all of that user's refresh tokens.

## Self-service password reset

Two endpoints, deliberately asymmetric about what they reveal.

| Endpoint | Rate limit | Answers |
|---|---|---|
| `POST /auth/forgot-password` | 5/h per IP+email | **Always `200`**, same body, whether or not the address is registered |
| `POST /auth/reset-password` | 10/15min per IP | `RESET_TOKEN_EXPIRED` / `RESET_TOKEN_USED` / `RESET_TOKEN_INVALID`, named |

> **Why the asymmetry.** Reporting "no account with that address" on the request step would make
> it a membership oracle — anyone could enumerate who has a Calendra account. The only observable
> difference is whether an email arrives. On the *reset* step there is nothing left to protect:
> whoever holds a token already knows the account exists, and "expired" versus "invalid" is the
> difference between a user who requests a new link and one who gives up. The page reflects it —
> a dead link **replaces** the form rather than showing an error above it, because retrying
> cannot help.

**The token.** 32 random bytes, emailed as a link to `/reset-password?token=…`. Only its
**SHA-256** is stored, in `password_reset_tokens` — same pattern as [[Data-Model]]'s
`TrustedDevice`. One hour, single use. Requesting a new link marks any outstanding one used, so
an email forwarded or leaked earlier does not stay live.

**The consume is race-safe.** Marking used is a conditional `updateMany` on
`{ id, usedAt: null }` inside the transaction; a count of zero throws. Two requests arriving
together both read an unused row, but only one can write a password.

**A reset revokes every live refresh token**, exactly like the admin-triggered path above — a
reset is the standard response to a suspected compromise, so the attacker's session goes with it.

`/reset-password` is in the middleware's public paths: the visitor arrives from an email and is
by definition signed out.

> ⚠️ **The migration creating `password_reset_tokens` has not been applied** — see
> [[Backlog]] FIX-20. Both endpoints fail until it is.

→ [[2026-10-20-self-service-password-reset]]

## Code map

| Concern | Location |
|---|---|
| Login / refresh / 2FA | `apps/api/src/services/auth.service.ts` |
| JWT sign / verify | `apps/api/src/lib/jwt.ts` |
| TOTP + device tokens | `apps/api/src/lib/totp.ts` |
| Endpoints | `apps/api/src/routes/auth.routes.ts` |
| Admin 2FA controls | `apps/api/src/routes/internal.routes.ts` |
| Cookie handling | `apps/web/src/app/api/auth/*` |
| Login modal — sign-in, 2FA and forgot steps | `apps/web/src/components/LoginModal.tsx` |
| Frontend routing | `apps/web/src/middleware.ts` |

## Edge cases

- **Passwords are bcrypt cost 10** throughout.
- **Logout is best-effort** — `revokeRefreshToken` swallows errors so logout always succeeds from
  the client's perspective. The access token remains valid until it expires (max 15 min).
- **The temp 2FA token is signed with `JWT_SECRET`**, the same secret as access tokens; it is
  distinguished only by `type: "2fa_pending"`, which `verifyTwoFactor` checks explicitly.
- **Booking tokens share that secret too** (`BOOKING_TOKEN_SECRET`), distinguished by
  `type: "booking"`. → [[OTP-Verification]]
- **No account lockout** — brute force is handled by rate limiting (10 attempts per 15 min per
  IP+email) rather than by disabling accounts. → [[Security-Controls]]
- **`isVerified` means admin-approved**, not email-confirmed. There is no email verification.
- **A password reset signs the user out everywhere**, by design. Worth saying in support copy.
- **`?next=` is lost before login completes**, so a visitor redirected to sign in always lands on
  their role home rather than the page they asked for. → [[Backlog]] FIX-17

## Related

[[Roles-and-Permissions]] · [[Multi-Tenancy]] · [[Impersonation-Ghost-Mode]] · [[Security-Controls]] · [[Onboarding]]
