---
title: Dev and production environments — auto-deploy dev, manual production
type: change
status: active
created: 2026-10-16
updated: 2026-10-16
change_type: chore
scope: ci
commit: a397f32
tags: [ci, deployment, environments, neon, railway, vercel]
source:
  - .github/workflows/ci.yml
  - apps/web/vercel.json
  - apps/api/src/lib/cors.ts
  - apps/api/src/app.ts
  - packages/db/prisma/schema.prisma
  - railway.toml
  - .env.example
related:
  - "[[ADR-0006-Dev-Prod-Environments]]"
  - "[[ADR-0004-CI-Gated-Deploys]]"
  - "[[Deployment-Pipeline]]"
  - "[[Environment-Setup-Runbook]]"
---

# Dev and production environments — auto-deploy dev, manual production

**Type:** chore · **Scope:** ci · **Commit:** `a397f32` · **Date:** 2026-10-16

## What changed

- A green push to `dev` now deploys: the API to Railway's `staging` environment, the web app as a
  Vercel Preview built with `dev`-branch Preview variables and aliased to a stable hostname.
- A push to `main` **no longer deploys**. Production deploys through *Actions → CI → Run
  workflow* on `main`, with the input `confirm = production`; that run re-tests and re-builds
  the commit first. A dispatch from another branch or with a wrong confirmation fails red.
- Vercel Git deploys are off for every branch, so all deploys come from CI.
- Prisma gains `directUrl` (FIX-13), so Neon migrations use the direct endpoint.
- `CORS_ORIGIN` takes a comma-separated list of exact origins (FIX-15).
- Railway gets a `/health` healthcheck (IMP-24).

## Why

Owner's rule: every green change goes to dev; production needs a manual go-ahead. GitHub
Environment reviewers are not available for a private repo on a personal Free plan, so the
go-ahead is a `workflow_dispatch`. Dev moves to a Neon branch so both tiers run the same database
product (IMP-22). Reasoning and alternatives: [[ADR-0006-Dev-Prod-Environments]].

## Files touched

- `.github/workflows/ci.yml` — `workflow_dispatch` trigger with `confirm` input; confirmation
  check as the first step of `test`; concurrency key includes the event name; `deploy-dev-api`,
  `deploy-dev-web` (push to `dev`); `deploy-api`/`deploy-web` renamed `deploy-prod-api`/
  `deploy-prod-web` and moved from push-to-`main` to dispatch-on-`main`; per-job deploy
  concurrency groups
- `apps/web/vercel.json` — `git.deploymentEnabled: false` (was `{ main: false }`)
- `apps/api/src/lib/cors.ts` + `cors.test.ts` — **new**; `parseCorsOrigins()`
- `apps/api/src/app.ts` — uses `parseCorsOrigins(process.env.CORS_ORIGIN)`
- `packages/db/prisma/schema.prisma` — `directUrl = env("DIRECT_URL")`
- `railway.toml` — `healthcheckPath = "/health"`, `healthcheckTimeout = 300`
- `.env.example`, `packages/db/.env` (local, untracked) — `DIRECT_URL`

## Impact

Nobody user-facing. **Operational — read before the next deploy:**

- Railway must have `DIRECT_URL` in both environments, or `migrate deploy` fails at boot. The new
  healthcheck keeps the previous container serving, so it fails safe, but the release stalls.
- New GitHub secret `RAILWAY_TOKEN_DEV` and variable `VERCEL_DEV_ALIAS` are required, or the dev
  deploy jobs fail.
- Until the Vercel Preview variables are set, the dev web build still bakes in production's API
  URL (FIX-12 stays blocked).
- Merging to `main` no longer ships. Someone has to press the button.

All dashboard steps, in order: [[Environment-Setup-Runbook]].

## Docs updated

- [[ADR-0006-Dev-Prod-Environments]] — new
- [[Environment-Setup-Runbook]] — new
- [[Deployment-Pipeline]] — environments, gate, triggers, required configuration, gaps rewritten
- [[ADR-0004-CI-Gated-Deploys]] — amendment note
- [[Environment-Variables]] — `DIRECT_URL`; `CORS_ORIGIN` is a list; production checklist
- [[Security-Controls]], [[System-Architecture]], [[Testing-Standards]] — CORS and CI wording
- [[Backlog]] — FIX-13, FIX-15, IMP-24 done; FIX-12, IMP-22 blocked on dashboard steps; added
  IMP-27 (web tests flake under turbo parallelism) and IMP-28 (no PR previews)
- Repo `CLAUDE.md` — CI section

## Verification

- `pnpm turbo run test build --concurrency=2` — 7/7 tasks successful, `cors.test.ts` included.
  An earlier run at default concurrency failed `@bookit/web#test` while the suite passed alone
  (258/258) — pre-existing load flake, logged as IMP-27.
- `prisma generate` succeeds with neither `DATABASE_URL` nor `DIRECT_URL` set, as in CI.
- `ci.yml` parsed with `js-yaml` and the graph asserted: dev jobs need `[test, build]` (+ api
  before web) on push to `dev`; prod jobs need `[test, build]` (+ api before web) on dispatch
  from `main` with `confirm == 'production'`.

**Not verified end-to-end** — neither deploy path has run; the secrets and dashboard steps are
not done yet. The first push to `dev` after the runbook is the real test.
