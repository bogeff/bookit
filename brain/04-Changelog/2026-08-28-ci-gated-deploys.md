---
title: Make CI the only path to production
type: change
status: active
created: 2026-08-28
updated: 2026-08-28
change_type: chore
scope: ci
commit: uncommitted
tags: [ci, deployment, environments, infrastructure]
source:
  - .github/workflows/ci.yml
  - .husky/pre-push
  - apps/web/vercel.json
related:
  - "[[ADR-0004-CI-Gated-Deploys]]"
  - "[[Deployment-Pipeline]]"
---

# Make CI the only path to production

**Type:** chore · **Scope:** ci · **Commit:** `uncommitted` · **Date:** 2026-08-28

## What changed

Production deploys now run as jobs inside `ci.yml` with `needs: [test, build]`, instead of being
triggered independently by Railway and Vercel on push. Auto-deploy for `main` is disabled on
Vercel via a new `apps/web/vercel.json`. CI additionally runs on pushes to `dev`, which it never
did before, and the `pre-push` hook now gates `build` as well as `test`.

## Why

All three systems fired on the same git event in parallel and none waited for the others, so a
red CI run reached production anyway — CI was a notification, not a gate. Gating the *merge* via
branch protection was the obvious fix and is unavailable: GitHub does not enforce rulesets on a
private repository under a personal Free plan. The gate therefore moved to the deploy.
Reasoning and alternatives: [[ADR-0004-CI-Gated-Deploys]].

## Files touched

- `.github/workflows/ci.yml` — added `dev` to push triggers; added a `concurrency` group that
  cancels superseded runs everywhere except `main`; added `deploy-api` and `deploy-web` jobs
  gated on `needs: [test, build]` and `push` to `refs/heads/main`
- `apps/web/vercel.json` — **new**; `git.deploymentEnabled.main = false`
- `.husky/pre-push` — replaced four per-package `test` invocations with
  `turbo run db:generate` then `turbo run test build`

## Impact

Nobody user-facing. For developers: a push to `dev` now runs CI, and `pre-push` takes longer on a
cold Turbo cache (~5 min) though a warm cache replays in about a second.

**Deploys will not work until the repository is configured.** Required in
GitHub → Settings → Secrets and variables → Actions — secrets `RAILWAY_TOKEN`, `VERCEL_TOKEN`,
`VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`; variable `RAILWAY_SERVICE`. Railway's own auto-deploy
trigger must also be turned off, or it will keep deploying on push and the gate is moot.

## Docs updated

- [[Deployment-Pipeline]] — new
- [[ADR-0004-CI-Gated-Deploys]] — new
- [[Backlog]] — added FIX-12 … FIX-15 and IMP-22 … IMP-24 from findings during this work

## Verification

`pnpm turbo run test build` — 7/7 tasks successful. `.husky/pre-push` executed directly: exit 0,
full-turbo replay in 1.2 s, changelog reminder fires as designed. `ci.yml` parsed with `js-yaml`
and the job graph asserted: `deploy-api` needs `[test, build]`, `deploy-web` needs
`[test, build, deploy-api]`, both guarded to `push` on `main`.

**Not verified end-to-end** — the deploy jobs have never run, because the secrets above are not
yet set. First merge to `main` is the real test.
