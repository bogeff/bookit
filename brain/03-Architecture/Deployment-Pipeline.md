---
title: Deployment Pipeline
type: architecture
status: active
created: 2026-08-28
updated: 2026-11-27
tags: [ci, deployment, environments, infrastructure]
source:
  - .github/workflows/ci.yml
  - .husky/pre-push
  - apps/web/vercel.json
  - railway.toml
  - Dockerfile
  - packages/db/prisma/schema.prisma
related:
  - "[[ADR-0004-CI-Gated-Deploys]]"
  - "[[ADR-0010-Single-Production-Environment]]"
  - "[[ADR-0006-Dev-Prod-Environments]]"
  - "[[Environment-Setup-Runbook]]"
  - "[[System-Architecture]]"
  - "[[Testing-Standards]]"
  - "[[Environment-Variables]]"
---

# Deployment Pipeline

How code reaches an environment, and what stops it when it should not.

> **The rule:** there is one deployed environment — production — and it deploys only when a
> person asks for it, on `main`, after that same run has re-tested and re-built the commit.
> → [[ADR-0010-Single-Production-Environment]]

> 🔴 **GitHub Actions is billing-blocked — no workflow can start at all.** Verified 2026-11-27 on
> run `46069918159`: *"The job was not started because recent account payments have failed or your
> spending limit needs to be increased."* Since `workflow_dispatch` is the only route to
> production, **nothing can ship** until this clears, and the three preconditions in
> [[CLAUDE]] §5 cannot even be attempted. **It does not hold up the database coming back** — that
> happens at the Neon reset regardless; do not wait on billing for it. Owner's action: GitHub →
> Settings → Billing & plans, and note that a failed payment and spent minutes resolve
> differently: if it is a payment, 1 December fixes Neon and leaves Actions blocked.
> → **FIX-35**, and [[Environment-Setup-Runbook]] §F step 0.

> ⏸ **Automatic CI runs are paused until 2026-12-01.** The `push` and `pull_request` triggers in
> `ci.yml` are commented out to stop spending Actions minutes. The gate is `.husky/pre-push` plus
> the test numbers recorded in each PR. → IMP-38
>
> **This pause is now the lesser of two problems.** It was taken to save minutes; FIX-35 above
> means there are no minutes to spend. Restoring the triggers while Actions is blocked would only
> queue runs that cannot start, so clear the billing first.

> 🔴 **The production database is unreachable as of 2026-11-27.** The Neon project exhausted its
> free-plan allowance on 2026-11-17 08:33 UTC and answers HTTP 402; the allowance resets
> 2026-12-01. `/health` returns 200 throughout because it never queries. Full account:
> [[2026-11-27-single-production-environment]].
>
> **It comes back by itself at the reset — no deploy, no action.** What emptied the allowance was
> the dev tier's five-minute poller; the dev branch is gone, and production's own hourly timer is
> ~60 active hours a month, inside the allowance. (Said here for a while as "a four-step sequence
> that must be run in order", on a diagnosis that had production polling every five minutes. It
> never did.) The sequence in [[Environment-Setup-Runbook]] §F is **prevention and pending work**,
> and its real trap is that the *next deploy* carries the five-minute poller to production for the
> first time — set both poll variables to `0` before it, not after.

## Environments

| Tier | Git | Web (Vercel) | API (Railway) | Database (Neon) | Deploys |
|---|---|---|---|---|---|
| Production | `main` | Production — `calendra.mk` (`www` redirects) | `production` environment — `api.calendra.mk` | `production` branch | manual `workflow_dispatch` |

**There is no second deployed tier — for now.** No dev, no staging, no PR previews. This is a
pause taken for cost, not a judgement that one tier is the right shape: restoring the second one
is **FEAT-33**, triggered by the first paying client or a second developer, with the steps and the
three things to do differently written out there. `dev` remains the
working git branch and merges to `main`; it simply has nowhere to deploy to, so a merge is not a
release. What that costs — nothing rehearses a release, migrations included — is stated in
[[ADR-0010-Single-Production-Environment]] § *Consequences*. Development runs against **local
Postgres**; the Neon project holds one branch.

**One database product.** Prisma reads `DATABASE_URL` (pooled) at runtime and `DIRECT_URL`
(direct) for `migrate`. Both must be set wherever the API boots.

**Nothing on a timer may hold the database awake.** Neon suspends an idle compute after five
minutes, so any poll shorter than that keeps it up around the clock — which is what exhausted the
allowance. Both in-process workers read their interval from the environment and treat `0` as an
off switch; while the project is on the free plan, production sets both to `0`.
→ [[Environment-Variables]]

Setting it all up in the dashboards: [[Environment-Setup-Runbook]].

## The gate

> **CI is the only path to any deployed environment.** ([[ADR-0004-CI-Gated-Deploys]])

1. **Platform auto-deploy is off.** Vercel for every branch via `apps/web/vercel.json` →
   `git.deploymentEnabled: false`; Railway by disconnecting the repo / disabling the deploy
   trigger.
2. **Every deploy job declares `needs: [test, build]`** inside the same workflow run, so a red test
   or build makes it unreachable rather than late.
3. **Production additionally needs a human**: `workflow_dispatch` on `main` with the input
   `confirm` set to `production`. A dispatch from another branch, or with any other text, fails
   the `test` job at its first step — it goes red rather than green-with-everything-skipped.
4. **The Railway token is environment-scoped**: `RAILWAY_TOKEN` reaches `production` only.

API deploys before web (`deploy-prod-web` needs `deploy-prod-api`), so an endpoint a release
depends on exists before the frontend that calls it.

**Why `workflow_dispatch` and not an approval environment:** GitHub Environment reviewers are not
available for a private repository on a personal Free plan — the same limitation that ruled out
branch protection. Reasoning: [[ADR-0006-Dev-Prod-Environments]], carried forward unchanged by
[[ADR-0010-Single-Production-Environment]].

## Triggers

| Event | Runs |
|---|---|
| push to `main` or `dev` | ⏸ **nothing until 2026-12-01** — trigger commented out (was: test → build) |
| any pull request | ⏸ **nothing until 2026-12-01** — trigger commented out (was: test → build) |
| *Run workflow* on `main`, confirm = `production` | test → build → deploy-prod-api → deploy-prod-web |

While the two automatic triggers are paused, **the pre-push hook is the only gate**, and a PR
records its local test numbers in place of a CI check. → IMP-38

`concurrency` cancels superseded runs on every ref **except `main`**, and the group key includes
the event name so a push to `main` never displaces a queued production dispatch. Each deploy job
also has its own concurrency group; production's never cancels.

## Health and migrations

`railway.toml` sets `healthcheckPath = "/health"` (timeout 300 s). Railway keeps the previous
container serving until the new one answers, so a failed boot migration never takes traffic.
**That is why `/health` stays 200 when the database is down** and reports reachability in its body
instead: a failing healthcheck would block the deploy and loop the container through an outage it
cannot fix. The endpoint that *does* fail is `/health/ready` → [[API-Surface]].
Migrations still run at container boot (IMP-23).

## Local gate

`.husky/pre-push` mirrors CI: `turbo run db:generate`, then `turbo run test build`. It is
blocking. `build` is included because the test suite does not catch bundler failures — commits
`53a0484` (webpack `extensionAlias`) and `2d2045c` (missing `tsconfig.base.json` in the Docker
image) both passed tests locally and broke only in the deploy.

`lint` is **not** gated yet: `@bookit/ui` fails `tsc --noEmit` because `packages/ui/tsconfig.json`
inherits `lib: ["ES2022"]` with no `DOM`. Tracked as FIX-14 in [[Backlog]]. Add `lint` to the hook
and to `ci.yml` together once it is green — note that `@bookit/api` builds with esbuild, which
does **no** type checking, so `lint` is the only thing that would catch an API type error.

## Required repository configuration

GitHub → Settings → Secrets and variables → Actions.

| Kind | Name | Used by |
|---|---|---|
| secret | `RAILWAY_TOKEN` | production API — project token scoped to `production` |
| secret | `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | the web deploy |
| variable | `RAILWAY_SERVICE` | the API deploy |

`RAILWAY_TOKEN_DEV`, `VERCEL_DEV_ALIAS` and `RAILWAY_DEV_ENVIRONMENT` were deleted on 2026-11-27
with the dev tier. Nothing else is needed; a fifth entry means someone added a tier.

## Gaps

- **IMP-23** — migrations run unattended at container boot, and now nothing rehearses them.
- **IMP-37** — the in-process pollers belong behind an external scheduler, not a `setInterval`
  against a scale-to-zero database.
- **IMP-38** — restore the paused `push` / `pull_request` CI triggers on 2026-12-01.
- **IMP-39** — *code half done 2026-11-27*: `/health` now reports database reachability without
  querying, and `/health/ready` answers 503 when the database is unreachable
  ([[2026-11-27-health-reports-database-reachability]]). **Still open:** no uptime check is
  pointed at `/health/ready`, so nothing alerts anybody yet.
- ~~**FIX-20**~~ — closed 2026-11-27: local `.env` files point at local Postgres.
- ~~**IMP-28**~~ — moot: there is no preview tier to add previews to.
