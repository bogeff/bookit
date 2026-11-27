---
title: Railway October 21 incident — dev credentials rotated, and what the audit found
type: change
status: active
created: 2026-10-25
updated: 2026-10-25
change_type: security
scope: infra
commit: —
tags: [security, incident, railway, neon, vercel, environment-variables, rotation]
source:
  - .github/workflows/ci.yml
  - apps/api/src/routes/upload.routes.ts
  - apps/api/src/services/notification.service.ts
  - railway.toml
related:
  - "[[Security-Controls]]"
  - "[[Environment-Variables]]"
  - "[[Environment-Setup-Runbook]]"
  - "[[Deployment-Pipeline]]"
  - "[[OTP-Verification]]"
  - "[[Backlog]]"
---

# Railway October 21 incident — dev credentials rotated, and what the audit found

**Type:** security · **Scope:** infra · **Commit:** `—` (no code changed) · **Date:** 2026-10-25

Opens **FIX-26**, **FIX-27**, **FIX-28**, **IMP-32**, **IMP-33**, **DISC-17**.

## The incident

On **2026-10-21 22:36 UTC** Railway disclosed unauthorised access to the systems that store
customer environment variables, including decrypted contents for some customers. Vercel
independently removed the Railway integration from its Marketplace and disabled it across the
platform (`disabledAt` 2026-10-22 18:27 UTC).

Railway's follow-up to this workspace on **2026-10-23 20:50 UTC** stated:

> Your workspace does not meet the criteria we used to identify higher-risk workspaces. … This
> does not rule out compromise.

The platform incident was **resolved 2026-10-23 22:06 UTC**. Rotation still applies.

## What was actually exposed

Only what was in Railway. The `calendra-api` variable set is narrower than first assumed:

| In Railway (both environments) | Not in Railway at all |
|---|---|
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Twilio / SMS gateway — never configured |
| `DATABASE_URL`, `DIRECT_URL` (Neon) | SMTP, `ADMIN_EMAIL` — never configured |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | Casys — not integrated |

`JWT_SECRET` is the worst case: it signs access tokens, refresh tokens, 2FA temp tokens **and
booking tokens**, so it would permit a forged `internalAdmin` token and an OTP bypass.

## No evidence of tampering

- **Neon** control plane: only `start_compute` / `suspend_compute`. No new roles, branches or
  resets. `production` has one role, `neondb_owner`, untouched since April. Note this log records
  only control-plane actions — a `psql` session with a stolen `DATABASE_URL` would leave no trace.
- **Vercel** activity log, 2026-10-18 →: exactly two env-var events, both by `bogeff`, twenty
  seconds apart, both on `babylon-web`. **Zero** events from any Railway principal — although the
  integration did hold `read-write:project-env-vars` scoped to all projects.
- **Railway** deployments: every one in project history triggered by the account owner.
- Nothing was removed. Both environments' variable sets still match
  [[Environment-Setup-Runbook]] step B2.

## What was rotated (dev only)

1. `JWT_SECRET` and `JWT_REFRESH_SECRET` — fresh 48-byte random values.
2. Neon `neondb_owner` password on branch `br-morning-art-ale523vx` (dev), and
   `DATABASE_URL` / `DIRECT_URL` rewritten to match.
3. `API_BASE_URL` added — see below.

Verified: `prisma migrate deploy` reached the **direct** host ("No pending migrations to apply"),
the API logged "Database connected successfully" on the **pooled** host, `/health` returned 200,
and a database-backed public endpoint returned live seeded rows.

**Production is untouched.** Its JWT secrets and Neon credentials are still the pre-incident ones.

## Three findings the audit turned up, unrelated to the incident

- **`R2_PUBLIC_URL` was never set in either environment** → FIX-26. `upload.routes.ts:61` gates
  the R2 branch on all five `R2_*` variables, so every logo upload has been silently taking the
  local-disk fallback, on a filesystem Railway wipes each deploy. [[Environment-Variables]]
  already warned about this; nobody had compared it to the live values.
- **No SMS credentials on either environment** → IMP-32, and the unconfigured transport logs the
  OTP and phone number in plaintext → FIX-27. Checked: no `[sms]` lines in either environment's
  logs, so it is latent rather than realised.
- **Dev had `API_PUBLIC_URL`, but the code reads `API_BASE_URL`** (`upload.routes.ts:103` is the
  only reader). Dev was falling back to `http://localhost:4000`. Fixed by setting `API_BASE_URL`
  to `https://bookit-production-9afc.up.railway.app`. The stale `API_PUBLIC_URL` remains — the
  Railway API can set variables but not delete them; remove it in the dashboard.

## Two operational surprises

- **A variable change produces no redeploy** → DISC-17. The service's GitHub source is
  deliberately disconnected (runbook step B6) and `railway up` uploads a snapshot, so Railway
  reports `canRedeploy: false` and setting five dev variables created no deployment. The rotation
  only took effect after re-running the dev CI run. [[Environment-Setup-Runbook]]'s claim of a
  one-click rollback has been corrected in the same session.
- **The web build needs Google Fonts at build time** → FIX-28. The first re-run failed with
  `next/font` `TypeError: Cannot read properties of null (reading '1')`. The attempt that had
  "passed" on 2026-10-21 was a Turbo cache hit; this one was a cache miss and actually rebuilt.
  A retry succeeded, so it is flaky, not broken — but CI is only green while the cache holds.

## Still to do

Production rotation (JWT + Neon), the R2 access key in Cloudflare, both Railway project tokens,
`VERCEL_TOKEN`, and the Railway account password + 2FA. Token creation is not exposed by either
platform's API, and there is no Cloudflare connector, so those are dashboard work.

## Related

[[Security-Controls]] · [[Environment-Variables]] · [[Environment-Setup-Runbook]] · [[Backlog]]
