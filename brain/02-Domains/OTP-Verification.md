---
title: OTP Verification
type: domain
status: active
created: 2026-07-27
updated: 2026-12-01
tags: [auth, booking, notifications, security]
source:
  - apps/api/src/services/otp.service.ts
  - apps/api/src/routes/public.routes.ts
  - packages/config/src/booking.ts
  - apps/web/src/app/(public)/book/[businessSlug]/confirm/ConfirmBooking.tsx
related:
  - "[[ADR-0012-Allowlisted-Demo-OTP]]"
  - "[[Public-Booking-Flow]]"
  - "[[Notifications]]"
  - "[[Security-Controls]]"
---

# OTP Verification

> A 6-digit SMS code proves a customer controls the phone number they booked with.
> For unregistered customers, the phone **is** the identity.

## Rules

1. **Three — and only three — bypass cases** for a real customer booking:
   1. Customer pays a deposit via Casys → booking confirmed immediately
   2. A `clientManager`/`clientAdmin` adds the booking manually → OTP skipped
   3. *(v2, not built)* Registered customer with an already-verified phone
2. **Codes are hashed at rest.** `bcrypt`, never plaintext, in `OtpCode.codeHash`.
3. **Codes are single-use.** Marked `used: true` on successful verify.
4. **Banned phones cannot request a code** — checked before generation.
5. **Two independent rate limits** — per-phone (service layer) and per-IP (middleware).
6. **Verifying does not create the booking.** It issues a short-lived JWT that authorises one.

## Parameters

From `packages/config/src/booking.ts`:

| Constant | Value | Meaning |
|---|---|---|
| `OTP_TTL_MINUTES` | 10 | Code lifetime |
| `OTP_CODE_LENGTH` | 6 | Digits |
| `OTP_MAX_SENDS_PER_PHONE_PER_WINDOW` | 3 | Sends per phone per window |
| `OTP_RATE_WINDOW_MINUTES` | 10 | The window |
| `BOOKING_TOKEN_TTL_MINUTES` | 15 | Life of the post-verify JWT |

## How it works

```mermaid
sequenceDiagram
    participant C as Customer
    participant A as API
    participant DB as Postgres
    participant S as SMS gateway

    C->>A: POST /public/otp/send { phone }
    A->>A: normalizePhone → +389XXXXXXXX
    A->>A: isValidMKPhone? else 400
    A->>DB: bannedPhone lookup → 429 if banned
    A->>DB: count sends in last 10 min → 429 if ≥ 3
    A->>A: crypto.randomInt → 6 digits
    A->>DB: store bcrypt hash + expiry
    A->>S: send OTP_VERIFY template
    A-->>C: 200 OK

    C->>A: POST /public/otp/verify { phone, code }
    A->>DB: latest 5 unused, unexpired codes for phone
    A->>A: bcrypt.compare each
    alt match
        A->>DB: mark used
        A-->>C: bookingToken (JWT, 15 min)
    else no match
        A-->>C: 401 INVALID_OTP
    end
```

### Send

`sendOtp(phone)` in `apps/api/src/services/otp.service.ts`:

1. Ban check → `{ success: false }`, surfaced as **429**.
2. Rate check — counts `OtpCode` rows for this phone created inside the window.
3. Generate with `crypto.randomInt` (CSPRNG, not `Math.random`), zero-padded.
4. Store the bcrypt hash with a 10-minute expiry.
5. Dispatch SMS. → [[Notifications]]

### Verify

`verifyOtp(phone, code)`:

- Fetches the **5 most recent** unused, unexpired codes for the phone, newest first, and
  `bcrypt.compare`s each. Trying several tolerates a customer who requested a second code and
  then typed the first.
- On match: marks that row `used` and returns `true`.

### The booking token

On success the route signs a JWT — **not** a session token:

```ts
{ phone: "+389XXXXXXXX", type: "booking" }
```

Signed with `BOOKING_TOKEN_SECRET` (same secret as access tokens), 15-minute expiry.
`POST /public/bookings` requires it and rejects when `type !== "booking"` or when the payload's
phone differs from the submitted one. That binding is what stops a token from being reused for a
different number.

## Rate limiting

Two layers, deliberately different keys:

| Layer | Key | Limit | Stops |
|---|---|---|---|
| Service (`otp.service.ts`) | phone | 3 / 10 min | Bombing one number |
| Middleware `otpSendLimiter` | IP (/64 for IPv6) | 5 / 10 min | One host rotating numbers |
| Middleware `otpVerifyLimiter` | IP + phone | 20 / 10 min | Brute-forcing a code |

20 attempts against 10⁶ permutations makes guessing infeasible while tolerating a clumsy typist.
→ [[Security-Controls]]

## Development bypass

```ts
const ALLOW_DEV_OTP_BYPASS =
  process.env.OTP_DEV_BYPASS === "true" && process.env.NODE_ENV !== "production";
if (ALLOW_DEV_OTP_BYPASS && code === "000000") return true;
```

`000000` verifies any phone number, so the booking flow can be exercised without an SMS gateway.
It is **opt-in and double-guarded**: an environment must set `OTP_DEV_BYPASS=true`, *and* not be
production. The API logs a warning at boot whenever it is on.

| `OTP_DEV_BYPASS` | `NODE_ENV` | `000000` |
|---|---|---|
| `true` | anything but `production` | ✅ accepted |
| unset / anything else | anything | ❌ rejected |
| `true` | `production` | ❌ rejected |

> **Why opt-in.** The guard used to be `NODE_ENV !== "production"` alone, which assumes the only
> non-production environment is a laptop. It is not: the dev API is internet-facing (FIX-19), and
> *anything* whose `NODE_ENV` was never explicitly set to `production` — a staging container, a
> preview, a misconfigured deploy — accepted `000000` for any phone number, from anyone. That is
> the whole OTP trust boundary, open by default. An environment now has to ask.
> → [[2026-10-20-security-otp-admin-email-booking-switch]]

**Set it locally, never on a deployed environment.** It lives in the untracked
`apps/api/.env` and is documented in `.env.example`.

## Demo OTP

A **second** bypass, for demonstrating the flow where no SMS provider is configured (IMP-32). It
accepts a fixed code — but **only for phone numbers on an explicit allowlist**.

```ts
if (DEMO_OTP && code === DEMO_OTP.code && DEMO_OTP.phones.has(normalizePhone(phone))) {
  return true;
}
```

| | `OTP_DEV_BYPASS` | Demo OTP |
|---|---|---|
| Code | `000000`, fixed | `DEMO_OTP_CODE`, configured |
| Which phones | **any** | only those in `DEMO_OTP_PHONES` |
| In production | never | **allowed** |
| Needs | one variable | **both** variables |

**Why this one may run in production when the dev bypass may not.** The control is *who*, not
*where*. A guard keyed on the environment asks "is this deployment safe?", which no process can
answer about itself — assuming it could is what FIX-01 found to be false. An allowlist asks "is
this *this* number?", which it can answer exactly. So knowing the demo code buys an attacker
nothing: they cannot verify a number the operator did not list, and no real customer's phone can
be claimed with it. Six digits is not a secret; a finite list is a boundary.
→ [[ADR-0012-Allowlisted-Demo-OTP]]

Every misconfiguration fails **closed**:

| Condition | Result |
|---|---|
| Both variables set and valid | ✅ on, for the listed numbers only |
| Only one of the two set | ❌ off, warns |
| Code not exactly `OTP_CODE_LENGTH` digits | ❌ off, warns |
| No allowlist entry survives validation | ❌ off, warns |
| Either variable unset | ❌ off, silent |

Entries are normalised with `normalizePhone()` and then checked with `isValidMKPhone()`, so
`070111222` and `+389 70 111 222` are one entry, an invalid entry is dropped with a warning, and
empty entries from a trailing comma are ignored. The boot warning reports the **count** of
allowlisted numbers and never the numbers themselves — phone numbers do not go into log storage
here. → [[Security-Controls]], FIX-27, FIX-37

> **Somebody has to remember to unset it.** The boot warning is the only reminder, which is the
> weakest part of the arrangement.

## The web client is not a gate

Until 2026-12-01 the confirm step held a check of its own: `ConfirmBooking.tsx` rejected every code
except `000000` **in the browser**, before the API was called, and then on a failed server verify
posted the booking with a literal `"mock-booking-token"`. The API refused that token
(`public.routes.ts:387`), so it was a dead end rather than a bypass — but between the two halves,
public booking was **non-functional in production in both directions**. Both are gone. The API is
the only authority on whether a code is valid. → FIX-38

## Code map

| Concern | Location |
|---|---|
| Send / verify | `apps/api/src/services/otp.service.ts` |
| Endpoints | `apps/api/src/routes/public.routes.ts` |
| Token secret | `apps/api/src/lib/jwt.ts` → `BOOKING_TOKEN_SECRET` |
| Rate limiters | `apps/api/src/middleware/rate-limit.middleware.ts` |
| SMS template | `packages/config/src/sms.ts` → `OTP_VERIFY` |
| Constants | `packages/config/src/booking.ts` |

## Edge cases

- **Expired codes are never cleaned up.** `OtpCode` rows accumulate; no purge job exists.
- **Rate limit counts sends, not successes** — a customer who requests three codes and then
  succeeds is still capped for the remainder of the window.
- **`sendOtp` awaits the SMS.** Unlike booking confirmations (fire-and-forget), a gateway
  timeout here delays the response.
- **Registered users are not exempt.** Bypass case 3 is documented but unbuilt — a customer with
  an account and a verified phone still receives an OTP.

## Related

[[Public-Booking-Flow]] · [[Notifications]] · [[Security-Controls]] · [[Authentication-and-2FA]]
