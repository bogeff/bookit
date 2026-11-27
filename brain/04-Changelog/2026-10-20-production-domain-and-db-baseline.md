---
title: Production on calendra.mk; production database baselined; CI checks the baked-in API URL
type: change
status: active
created: 2026-10-20
updated: 2026-10-25
change_type: chore
scope: infrastructure
commit: a397f32
tags: [deployment, environments, neon, railway, vercel, dns, migrations]
source:
  - .github/workflows/ci.yml
  - .gitignore
  - packages/db/prisma/migrations
related:
  - "[[ADR-0006-Dev-Prod-Environments]]"
  - "[[Deployment-Pipeline]]"
  - "[[Environment-Setup-Runbook]]"
  - "[[2026-10-16-dev-prod-environments]]"
---

# Production on calendra.mk; production database baselined; CI checks the baked-in API URL

**Type:** chore · **Scope:** infrastructure · **Commit:** `a397f32` · **Date:** 2026-10-18 → 2026-10-20

Carried out the [[Environment-Setup-Runbook]] with the owner. What was found and changed along the way.

## What changed

**Environments now live**

| | Web | API | Database |
|---|---|---|---|
| dev | `calendra-dev.vercel.app` (created by the first CI deploy) | `https://bookit-production-9afc.up.railway.app` (Railway `staging`) | Neon branch `dev`, `ep-broad-sea-alu405l4` |
| production | `https://calendra.mk` (`www` → 308 → apex; `bookit-web-seven.vercel.app` still attached) | `https://api.calendra.mk` (Railway `production`, service `calendra-api`) | Neon `ep-snowy-mountain-alu4crso` |

- **Neon dev branch** created from production, then `migrate reset` + seed — all 18 migrations
  replayed from zero, proving the history is sound. Holds seed data only.
- **Railway**: staging moved from Railway Postgres to Neon dev (Postgres service deleted);
  `DIRECT_URL` set in both environments; GitHub source disconnected in both; one project token per
  environment. Stale `API_PUBLIC_URL` variable deleted — no code reads it (renamed `API_BASE_URL`).
- **DNS at uhost** (`ns1–4.uhost.mk`): apex A → Vercel `216.198.79.1`; `www` CNAME → Vercel;
  `api` CNAME → `94xx9jre.up.railway.app` plus `_railway-verify.api` TXT. Email kept on uhost:
  `mail` A → `5.9.187.66` and MX → `mail.calendra.mk` (it previously pointed at the apex, which
  would have sent mail to Vercel once the apex moved).
- **Vercel**: `NEXT_PUBLIC_API_URL` split — Production → `https://api.calendra.mk`, Preview →
  the dev API. Previously one entry for both.
- **Production `CORS_ORIGIN` = `https://calendra.mk`** — a single value, because production still
  runs code from before `parseCorsOrigins` (see Impact).
- **CI** (`ci.yml`): each web deploy writes its `NEXT_PUBLIC_API_URL` to the run summary; dev fails
  if it is unset or points at `api.calendra.mk`; production fails unless it is exactly
  `https://api.calendra.mk`.
- **`.gitignore`**: `.env.*` (except `.env.example`) — `packages/db/.env.devbranch` holding the
  dev-branch credentials was not ignored by `.env` / `*.env`.

> [!warning] Correction, 2026-10-25 — the `API_PUBLIC_URL` cleanup reached production only
> The line above says the stale variable was deleted and renamed. In `production` it was. In
> `dev` it was not: on 2026-10-25 `dev` still carried `API_PUBLIC_URL` and had **no**
> `API_BASE_URL`, so `upload.routes.ts:103` had been falling back to `http://localhost:4000` ever
> since — dev handed browsers unreachable logo URLs. Fixed that day by setting `API_BASE_URL`;
> the dead `API_PUBLIC_URL` is still there, because Railway's API can set variables but not
> delete them. A reminder that "set in both environments" is worth verifying per environment.
> → [[2026-10-25-railway-incident-credential-rotation]]

## Production database baseline

Production boot failed with Prisma **P3005** ("schema is not empty") — the database was built with
`prisma db push` and had no `_prisma_migrations`. `migrate diff` showed it matched migrations 1–16
exactly and lacked only the two columns added by `20260607000000_add_allow_double_booking_to_businesses`
and `20260608000000_add_is_online_booking_enabled`. Fix: `migrate resolve --applied` for the first
16, then a redeploy, whose boot `migrate deploy` applied the last two. `migrate status`: up to date.

## Findings

- **Production and local development are the same database.** Every local `.env` points at
  `ep-snowy-mountain-alu4crso` — the production endpoint. This is the `neondb` that [[Backlog]]
  FIX-18 described as "a seeded development database, not production": both are true. Production
  has only ever held seed data; it has no real customers yet. Local work must move to the dev
  branch before launch → FIX-20.
- The production website appears to have been built against the **staging** API: on 2026-10-19,
  before the variable was changed, the live `calendra.mk` bundle referenced `…-9afc…` (staging),
  not production's `…-6077…`. If so, the live site read and wrote staging's Railway Postgres,
  not Neon. FIX-12 described the opposite
  direction; both directions are now closed.
- Neon cold starts surfaced as intermittent `P1001` from this machine; a retry succeeds. The URLs
  carry `connect_timeout=15`.

## Impact

- The comma-separated `CORS_ORIGIN` only works once the new API code is deployed. Until the first
  production dispatch, production's `CORS_ORIGIN` must stay a single origin; afterwards it can be
  `https://calendra.mk,https://www.calendra.mk`. The dev API currently echoes its two-origin value
  verbatim (old code) — fixed by the first dev deploy.
- Dev seed accounts have known passwords on an internet-facing API → FIX-19.

## Verification

`/health` 200 on both APIs; `access-control-allow-origin: https://calendra.mk` from
`api.calendra.mk`; the live `calendra.mk` JS bundles reference only `https://api.calendra.mk`;
DNS checked against `ns1.uhost.mk` and `8.8.8.8`; TXT value complete (64 hex). CI summary check
tested locally against dev, production and unset values; **not yet run on GitHub**.

## Docs updated

[[Environment-Setup-Runbook]] (A3 commands), [[Deployment-Pipeline]], [[Backlog]] (FIX-12, FIX-18,
IMP-22, FIX-19, FIX-20), [[Changelog-Index]]

## First CI run — four workflow fixes (2026-10-20)

The first pushes to `dev` (`a397f32`) exposed four bugs in `ci.yml`, fixed in order:

| Commit | Symptom | Cause | Fix |
|---|---|---|---|
| `a2e5b26` | `Invalid RAILWAY_TOKEN`, then `backboard.railway-develop.com … connection refused` | The job passed the target environment as **`RAILWAY_ENV`** — a variable the Railway CLI reads itself to pick Railway's *internal* backend (`staging` → railway-staging.com, `dev` → railway-develop.com) | Renamed to `TARGET_ENVIRONMENT` / `TARGET_SERVICE`. Never name a CI variable `RAILWAY_ENV`. |
| — | — | The Railway environment had been renamed `staging` → **`dev`** | GitHub variable `RAILWAY_DEV_ENVIRONMENT=dev`; workflow default is now `dev` |
| `f6d7c1a` | `spawn pnpm ENOENT` in `vercel build` | `vercel build` runs the project install itself; the web deploy jobs had no pnpm/Node | `pnpm/action-setup` + `setup-node` in both web deploy jobs |
| `073a6ed` | `vercel alias set` → `Error: User not found` | CLI alias command mishandles team-owned projects (`bogeffs-projects`) | Alias assigned via the REST API with explicit `teamId` |

Also hit: a Railway-wide "builds temporarily paused" incident (shown as **Limited Access** on the service) — not account-related.

Result: run on `073a6ed` all green; `https://calendra-dev.vercel.app` live behind Vercel Authentication; dev API on the new code, CORS answering `calendra-dev.vercel.app` and `localhost:3000` and refusing `calendra.mk`. **First production release through the pipeline:** `main` fast-forwarded to `fd3e950`; the push to `main` ran test + build with every deploy job skipped; then *Run workflow* with `confirm = production` (run `39499677036`) passed test → build → API → web. Verified: `api.calendra.mk/health` ok, CORS allows only `https://calendra.mk`, live bundles reference only `https://api.calendra.mk`, Night Shift homepage live, `www` → 308 → apex.
