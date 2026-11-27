---
title: ADR-0006 — Two environments; dev deploys itself, production waits for a human
type: decision
status: active
decision_status: superseded
superseded_by: "[[ADR-0010-Single-Production-Environment]]"
decided_on: 2026-10-16
created: 2026-10-16
updated: 2026-11-27
tags: [adr, ci, deployment, environments, neon, infrastructure]
source:
  - .github/workflows/ci.yml
  - apps/web/vercel.json
  - packages/db/prisma/schema.prisma
  - railway.toml
related:
  - "[[ADR-0004-CI-Gated-Deploys]]"
  - "[[Deployment-Pipeline]]"
  - "[[Environment-Setup-Runbook]]"
---

# ADR-0006 — Two environments; dev deploys itself, production waits for a human

**Status:** ⬛ **superseded** by [[ADR-0010-Single-Production-Environment]] (2026-11-27) ·
**Decided:** 2026-10-16 · **Amends:** [[ADR-0004-CI-Gated-Deploys]]

> **Superseded, 2026-11-27.** The deployed `dev` tier described below no longer exists: there is
> one environment, production, released by hand. The reasons are in
> [[ADR-0010-Single-Production-Environment]] — chiefly that nobody tested on dev, and that two
> Neon computes on the free plan exhausted the allowance and took the **production** database
> offline from 2026-11-17. Point 2 (\"Dev is automatic\") and the dev row of the table below are
> history. Points 3 and 5 — the `workflow_dispatch` go-ahead and `git.deploymentEnabled: false`
> — survive unchanged. Kept in place rather than archived, per the ADR convention in
> [[Decision-Index]].
>
> **This note is the design to resurrect, not a dead end.** The owner's position on 2026-11-27 is
> that a staging tier with a manual production gate was a real engineering process and should
> return once Calendra has clients. Everything below is therefore live reference material for
> **FEAT-33**, which carries the trigger and the restore steps.

> **Note, 2026-10-20:** the Railway environment described below as `staging` was renamed
> `staging` → `dev`. The decision is unchanged; only the environment's name is. GitHub variable
> `RAILWAY_DEV_ENVIRONMENT=dev`, and the workflow now defaults to `dev`. Current state:
> [[Deployment-Pipeline]].

## Context

Product rule from the owner: *every green change deploys to dev; production needs a manual
go-ahead once everything is good and CI is green.*

What existed: production deployed automatically on every green push to `main`
([[ADR-0004-CI-Gated-Deploys]]). Nothing deployed `dev` at all. Railway had a `staging`
environment with its own Postgres; production used Neon — two different database engines
(IMP-22). Vercel on Hobby has only *Production* and *Preview* — Custom Environments are Pro — and
the one `NEXT_PUBLIC_API_URL` was shared by both, so every preview wrote to production (FIX-12).

The obvious way to get a manual gate is a GitHub **Environment with required reviewers**.
**That is not available here**: environment protection rules for private repositories require a
paid plan (reviewers specifically require Enterprise), and `bogeff/bookit` is a private repo on a
personal Free plan — the same constraint that ruled out branch protection in ADR-0004.

## Decision

1. **Two tiers, mapped one-to-one onto git branches.**

   | | Git | API (Railway) | Web (Vercel) | Database (Neon) |
   |---|---|---|---|---|
   | dev | `dev` | `staging` environment | Preview deploy, aliased to a stable hostname | branch `dev` |
   | production | `main` | `production` environment | Production | branch `main` (root) |

2. **Dev is automatic.** A green push to `dev` runs `deploy-dev-api` → `deploy-dev-web`.
3. **Production is a `workflow_dispatch`.** A push to `main` only tests and builds. Production
   deploys when someone runs *Actions → CI → Run workflow* on `main` and types `production`.
   That run re-tests and re-builds the exact commit before deploying it, so the deploy keeps
   `needs: [test, build]` inside one run, as ADR-0004 requires.
4. **One database vendor, branched.** The Railway Postgres goes away. Dev is a Neon branch of the
   production project, so engine, pooler, TLS and cold-start behaviour are identical. Prisma
   gets `directUrl` so migrations use the direct endpoint and the app the pooled one.
5. **Vercel Git deploys are off entirely** (`git.deploymentEnabled: false`). Every deploy comes
   from CI. The dev web build pulls Preview variables **scoped to the `dev` branch**, which is how
   Hobby gets a distinct `NEXT_PUBLIC_API_URL` without Custom Environments.
6. **Separate Railway tokens per environment.** Railway project tokens are environment-scoped;
   `RAILWAY_TOKEN_DEV` cannot touch production.

## Consequences

**Good**

- The owner's rule is mechanically true: green `dev` → dev; production only by a deliberate act.
- Dev finally exercises the same database product as production. A Neon branch is a
  copy-on-write fork, so a production-shaped dev database costs seconds, not a dump/restore.
- No path writes to the production database from a non-production build any more (closes FIX-12
  once the Vercel variables are set).

**Bad**

- The go-ahead is enforced by *who can dispatch* (anyone with write access), not by a named
  approver. With one owner that is the same thing; it stops being enough when the team grows —
  revisit then (GitHub Enterprise, or an external approval step).
- A production deploy re-runs the full test + build (~5 min) rather than reusing the `main` push
  run's result. Accepted: reusing a result from another run is exactly the cross-workflow
  handshake ADR-0004 rejected.
- No PR previews: with Vercel Git deploys off, a PR gets CI but no deployed URL. Adding them
  needs CORS to accept generated hostnames — see IMP-28.
- Dev's Vercel alias sits behind Vercel Authentication (Hobby protects previews by default), so
  testers need a Vercel login or the protection must be relaxed.

**Neutral**

- `main` can be ahead of production. That is the point: merge when ready, ship when sure.

## Alternatives considered

| Option | Why not |
|---|---|
| GitHub Environment with required reviewers | Not available for a private repo on this plan. Would be the first choice on Enterprise. |
| Promote by merging `dev` → `main`, keep auto-deploy on `main` | Makes the merge the go-ahead. Merges happen for other reasons (hotfix sync, docs) and would ship without anyone deciding to. |
| Separate `deploy-production.yml` that checks the `main` run's status | Two workflows coordinating through the API — the race ADR-0004 removed. |
| Vercel Pro for a real `dev` Custom Environment | Costs money for something branch-scoped Preview variables already give. |
| Keep Railway Postgres for dev | Different engine from production — the IMP-22 problem. |
| Neon schema-only branch for dev | Copies no `_prisma_migrations` rows, so `migrate deploy` would replay everything onto existing tables. A full branch followed by `migrate reset` + seed gives parity *and* no customer data. |

## Related

[[ADR-0004-CI-Gated-Deploys]] · [[Deployment-Pipeline]] · [[Environment-Setup-Runbook]] ·
[[Environment-Variables]] · [[Backlog]]
