---
title: Environment Variables
type: resource
status: active
created: 2026-07-27
updated: 2026-12-01
tags: [reference, config, security]
source:
  - .env.example
  - apps/api/src/lib/jwt.ts
  - apps/api/src/services/email.service.ts
related: ["[[Security-Controls]]", "[[System-Architecture]]", "[[Environment-Setup-Runbook]]"]
---

# Environment Variables

> Every variable the system reads, and what happens without it.
> Canonical template: `bookit-project/.env.example`.

## Database

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | ✅ | Postgres connection string used at runtime. On Neon: the **pooled** endpoint (`-pooler` host). Prisma fails without it |
| `DIRECT_URL` | ✅ for migrate | **Direct** (non-pooled) endpoint, read only by `prisma migrate` — the pooler cannot hold the migration advisory lock. Locally, the same value as `DATABASE_URL`. Every container boot runs `migrate deploy`, so Railway needs it in both environments |

## JWT — security-critical

| Variable | Required | Default | Notes |
|---|---|---|---|
| `JWT_SECRET` | ✅ **in production** | `dev-secret-change-me` | Signs access tokens, 2FA temp tokens, **and booking tokens** |
| `JWT_REFRESH_SECRET` | ✅ **in production** | `dev-refresh-secret-change-me` | Signs refresh tokens |
| `JWT_EXPIRES_IN` | ⬜ | `15m` | Access token lifetime |
| `JWT_REFRESH_EXPIRES_IN` | ⬜ | `30d` | Refresh token lifetime |

> 🔒 **The API refuses to start in production** without the two secrets — `requireSecret()` in
> `apps/api/src/lib/jwt.ts` throws. Failing loudly beats running with a public default that would
> let anyone mint valid tokens. → [[Security-Controls]]
>
> Note `auth.service.ts` reads `JWT_SECRET` independently for the 2FA temp token, with the same
> production guard.

## API & Web

| Variable | Required | Default | Notes |
|---|---|---|---|
| `API_PORT` | ⬜ | `4000` | |
| `API_BASE_URL` | ⬜ | `http://localhost:4000` | Used to build local upload URLs |
| `CORS_ORIGIN` | ⬜ | `http://localhost:3000` | Comma-separated list of **exact** origins, credentials enabled. Production: `https://calendra.mk` only — there is no second deployed origin since [[ADR-0010-Single-Production-Environment]] |
| `NEXT_PUBLIC_API_URL` | ⬜ | `http://localhost:4000` | Browser-exposed |
| `WEB_BASE_URL` | ⬜ | first entry of `CORS_ORIGIN` | The public web origin, used to build links that land in an inbox — the password-reset link today. Falling back to `CORS_ORIGIN` means a correctly CORS-configured environment needs nothing extra, and a misconfigured one cannot mail a link to an origin the API would refuse |
| `NODE_ENV` | ⚠️ | — | See the warning below |
| `OTP_DEV_BYPASS` | ⬜ | unset | `true` makes the API accept the literal OTP `000000` for **any** phone. Local development only — never set it on a deployed environment. Ignored when `NODE_ENV=production`, and warns at boot when on → [[OTP-Verification]] |
| `DEMO_OTP_CODE` | ⬜ | unset | A fixed OTP that verifies **only** the numbers in `DEMO_OTP_PHONES`, for demonstrating the booking flow where no SMS provider is configured (IMP-32). Must be exactly 6 digits, or the feature stays off. **Unlike `OTP_DEV_BYPASS` this is permitted in production** — the allowlist is the control, not the code, so knowing it cannot verify an unlisted number. Warns at boot when on. Unset it when the demo is over → [[ADR-0012-Allowlisted-Demo-OTP]] |
| `DEMO_OTP_PHONES` | ⬜ | unset | Comma-separated allowlist for `DEMO_OTP_CODE`. Entries are normalised and validated as MK numbers, so `070111222` and `+389 70 111 222` are one entry; invalid entries are dropped with a warning. **Both variables are required** — either one alone leaves the feature inert, and there is no default list → [[OTP-Verification]] |

> ⚠️ **`NODE_ENV` controls two security behaviours.** Set it to `production` on any
> internet-facing deploy:
> 1. JWT secrets fall back to dev defaults
> 2. Cookies are only marked `secure` in production
>
> It is also the second guard on the **dev** OTP bypass — but as of 2026-10-20 it is no longer
> the *only* one. That bypass needs `OTP_DEV_BYPASS=true` as well, so an environment that simply
> forgot to set `NODE_ENV` is no longer wide open.
> → [[2026-10-20-security-otp-admin-email-booking-switch]]
>
> `NODE_ENV` does **not** gate the demo OTP, which is bounded by its allowlist instead and is
> allowed to run in production. → [[ADR-0012-Allowlisted-Demo-OTP]]

## In-process workers

Both workers below poll the database on a `setInterval`. **Neon suspends an idle compute after
five minutes, so any interval shorter than that holds the compute open around the clock.** The
five-minute reminder poll on the **dev** branch is what exhausted the free-plan allowance — Neon
gives 100 CU-hours **per project** and both branches shared Calendra's, so suspending it took the
**production** database offline with it on 2026-11-17.
Production's own image predates that worker and ran only the hourly SLA check; **the next deploy
is the first time the five-minute poller reaches production**, which is why both variables must be
`0` before it → [[2026-11-27-single-production-environment]].

| Variable | Required | Default | Notes |
|---|---|---|---|
| `REMINDER_QUEUE_POLL_MINUTES` | ⬜ | `15` | How often the reminder queue drains. Was `5`. `0` switches the worker off — no timer, no query → [[Notifications]] |
| `ONBOARDING_SLA_POLL_MINUTES` | ⬜ | `1440` | How often the onboarding SLA check runs. It measures a deadline in days, so daily is enough. `0` switches it off |

Parsing lives in `apps/api/src/lib/poll-interval.ts`: an unparseable or negative value warns and
falls back to the default, so a typo cannot silently stop reminders; only an explicit `0` disables.

> **While the Neon project is on the free plan, production sets both to `0`.** Even 15 minutes
> holds the compute open roughly a third of the time, which the allowance will not carry. Nothing
> is lost: no SMS provider is configured anywhere (**IMP-32**), so no reminder can be delivered —
> and a drain with no provider marks every row sent while sending nothing, so off is the safer
> state.

## SMS

| Variable | Required | Default | Notes |
|---|---|---|---|
| `SMS_PROVIDER` | ⬜ | `twilio` | `twilio` \| `custom` |
| `TWILIO_ACCOUNT_SID` | for Twilio | — | |
| `TWILIO_AUTH_TOKEN` | for Twilio | — | |
| `TWILIO_FROM_NUMBER` | for Twilio | — | |
| `SMS_GATEWAY_URL` | for custom | — | |
| `SMS_GATEWAY_TOKEN` | ⬜ | — | Sent as `Authorization: Bearer` |

**Without credentials**, both transports log a warning and return successfully — no crash,
no message. Local development works with no gateway. → [[Notifications]]

## Email (SMTP)

| Variable | Required | Default |
|---|---|---|
| `SMTP_HOST` | ⬜ | `smtp.gmail.com` |
| `SMTP_PORT` | ⬜ | `587` |
| `SMTP_SECURE` | ⬜ | `false` |
| `SMTP_USER` | for sending | — |
| `SMTP_PASS` | for sending | — |
| `SMTP_FROM` | ⬜ | `Calendra <SMTP_USER>` |
| `ADMIN_EMAIL` | ✅ for alerts | *(none)* |

Without `SMTP_USER`/`SMTP_PASS`, `emailEnabled()` returns false and sends are skipped with a
warning.

> **`ADMIN_EMAIL` has no default.** Leave it unset and `sendAdminRegistrationAlert()` sends
> nothing, logging a warning that names the business whose registration went unannounced. It
> used to fall back to a hardcoded personal address, which made a missing configuration look
> exactly like a working one — alerts arrived, in one individual's inbox, and nobody noticed.
> **Set it to a role account.**
> → [[2026-10-20-security-otp-admin-email-booking-switch]]

## Payments (Casys)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `PAYMENT_MOCK` | ⬜ | `true` | |
| `CASYS_MERCHANT_ID` | — | — | |
| `CASYS_SECRET_KEY` | — | — | |
| `CASYS_PAYMENT_URL` | — | — | |
| `CASYS_SUCCESS_URL` | — | — | |
| `CASYS_CANCEL_URL` | — | — | |
| `CASYS_CALLBACK_URL` | — | — | |

> ⚠️ **None of these are read by any code yet.** Casys is not integrated — the deposit path
> records a completed `Payment` without charging anything.
> → [[Deposits-and-Payments]]

## Storage (Cloudflare R2)

| Variable | Notes |
|---|---|
| `R2_ACCOUNT_ID` | |
| `R2_ACCESS_KEY_ID` | |
| `R2_SECRET_ACCESS_KEY` | |
| `R2_BUCKET_NAME` | e.g. `bookit-assets` |
| `R2_PUBLIC_URL` | Public base URL; a trailing slash is stripped |

**All five must be present** or the upload endpoint falls back to local disk — which is
**ephemeral on Railway**, so uploaded logos vanish on redeploy. Configure R2 for any real
deployment. → [[Security-Controls]]

## Testing

| Variable | Notes |
|---|---|
| `RATE_LIMIT_DISABLED` | `true` bypasses **all** rate limiters. **Never set in production** |
| `TZ` | Set to `UTC` in the utils vitest config for deterministic date tests |

`apps/api/vitest.config.ts` injects `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and
`NODE_ENV=test` so unit tests need no `.env`. → [[Testing-Standards]]

## Minimum viable local setup

```bash
DATABASE_URL="postgresql://user:password@localhost:5432/bookit"
DIRECT_URL="postgresql://user:password@localhost:5432/bookit"
JWT_SECRET="local-dev-secret"
JWT_REFRESH_SECRET="local-dev-refresh-secret"
API_PORT=4000
CORS_ORIGIN="http://localhost:3000"
NEXT_PUBLIC_API_URL="http://localhost:4000"
```

Everything else degrades gracefully: no SMS (use OTP `000000`), no email, local-disk uploads.

## Live state, measured 2026-10-25

> The whole point of the table above is to match reality. It did not. Measured against Railway's
> `calendra-api` in both environments while auditing the October 21 incident
> → [[2026-10-25-railway-incident-credential-rotation]]

**Set in `production`** (and, until 2026-11-27, in the now-deleted `dev` environment)**:** `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`,
`JWT_REFRESH_SECRET`, `NODE_ENV`, `CORS_ORIGIN`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`.

**Set nowhere:**

| Missing | Consequence |
|---|---|
| `R2_PUBLIC_URL` | Four of five `R2_*` is the same as none — uploads take the local-disk fallback, wiped each deploy → **FIX-26** |
| `TWILIO_*` / `SMS_GATEWAY_*` | OTP cannot be delivered, and the unconfigured transport logs the code in plaintext → **IMP-32**, **FIX-27** |
| `SMTP_*`, `ADMIN_EMAIL` | No email at all; registration alerts skipped with a warning |
| `WEB_BASE_URL` | Falls back to the first `CORS_ORIGIN` entry — documented and fine |

**Good:** `OTP_DEV_BYPASS` and `RATE_LIMIT_DISABLED` are absent in both, so neither is on.

> **Measured before the dev tier was removed.** The `dev` Railway environment and the Neon `dev`
> branch are gone as of 2026-11-27, so only the `production` column is still live. Two variables
> are now **missing from production and needed**: `REMINDER_QUEUE_POLL_MINUTES=0` and
> `ONBOARDING_SLA_POLL_MINUTES=0` → [[2026-11-27-single-production-environment]].

`API_BASE_URL` was absent from `dev` — it had `API_PUBLIC_URL`, which no code reads
(`upload.routes.ts:103` is the only reader). Set correctly 2026-10-25; the stale
`API_PUBLIC_URL` still needs deleting by hand, as Railway's API cannot remove a variable.

## Production checklist

- [ ] `NODE_ENV=production`
- [ ] `JWT_SECRET` and `JWT_REFRESH_SECRET` — strong, unique, rotated from any dev value
- [ ] `DATABASE_URL` = production Neon **pooled**, `DIRECT_URL` = production Neon **direct**
- [ ] `CORS_ORIGIN` set to the real web origin(s) only — never a dev or localhost origin
- [ ] `REMINDER_QUEUE_POLL_MINUTES=0` and `ONBOARDING_SLA_POLL_MINUTES=0` while Neon is on the
      free plan — a shorter poll exhausts the allowance and takes the database offline
- [ ] SMS provider configured (OTP is unusable without it)
- [ ] SMTP configured
- [ ] All five `R2_*` variables set — otherwise logos are lost on redeploy
- [ ] `ADMIN_EMAIL` set to a role account
- [ ] `RATE_LIMIT_DISABLED` **unset**

## Related

[[Security-Controls]] · [[System-Architecture]] · [[Notifications]] · [[Deposits-and-Payments]]
