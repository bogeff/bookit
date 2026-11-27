---
title: ADR-0010 — One environment; production, released by hand
type: decision
status: active
decision_status: accepted
decided_on: 2026-11-27
created: 2026-11-27
updated: 2026-11-27
tags: [adr, ci, deployment, environments, neon, infrastructure, cost]
source:
  - .github/workflows/ci.yml
  - apps/web/vercel.json
  - apps/api/src/index.ts
  - packages/config/src/booking.ts
related:
  - "[[ADR-0004-CI-Gated-Deploys]]"
  - "[[ADR-0006-Dev-Prod-Environments]]"
  - "[[Deployment-Pipeline]]"
  - "[[Environment-Setup-Runbook]]"
---

# ADR-0010 — One environment; production, released by hand

**Status:** accepted · **Decided:** 2026-11-27 · **Supersedes:** [[ADR-0006-Dev-Prod-Environments]]

## Context

[[ADR-0006-Dev-Prod-Environments]] gave Calendra two deployed tiers: `dev`, which deployed itself
on every green push, and `production`, which waited for a `workflow_dispatch`. Six weeks of
running it produced three facts the original decision could not have known.

**1. The dev tier cost more than it returned.** One owner, working on one branch, reviewed his own
changes. The dev deploy was a place for CI to put a build, not a place anybody tested. Its upkeep
was real: a second Railway environment and token, a Vercel Preview variable set scoped to a
branch, a stable alias to maintain, a CORS entry, a Neon branch, three GitHub secrets/variables,
and ~110 of the 294 lines of `ci.yml`.

**2. The free plans cannot carry two tiers.** On 2026-11-17 08:33 UTC the Neon project exhausted
its `free_v3` allowance and every branch stopped answering — HTTP 402, *"Your account or project
has exceeded the quota."* **The production database was unreachable for the rest of the
period**, and nobody noticed for ten days, because `/health` does not touch the database and
nothing watches the endpoints that do. Two computes had been running almost continuously: 425
active hours inside a 392-hour window, because two in-process workers polled the database on
timers shorter than Neon's five-minute suspend. The dev branch was half of that bill.

**3. Vercel disabled the Railway integration under us.** On 2026-10-22 Vercel removed the Railway
Marketplace integration platform-wide after Railway's October 21 environment-variable breach
([[2026-10-25-railway-incident-credential-rotation]]). The moving parts between the two platforms
were not ours to rely on.

A third tier was never in question. The choice was between keeping `dev` and spending to make it
viable, or collapsing to the one environment that has users.

## Decision

1. **One deployed environment: production.** `main` → Railway `production` + Vercel Production +
   the Neon `production` branch. There is no deployed `dev`, no preview tier and no staging.
2. **The release remains a deliberate act.** Production deploys only from
   *Actions → CI → Run workflow* on `main` with `confirm: production`, and that run re-tests and
   re-builds the exact commit first. [[ADR-0004-CI-Gated-Deploys]] is untouched: CI is still the
   only path in, and both deploy jobs still declare `needs: [test, build]` inside one run.
3. **Development is local.** Local `.env` files point at a local Postgres, not at any Neon branch.
   The Neon project holds one branch. This also closes FIX-20, which had every local `.env`
   pointing at the production database since April.
4. **Nothing on a timer may hold the database awake.** Both in-process workers take their interval
   from the environment, and `0` switches a worker off entirely — no timer, no query. Defaults sit
   clear of Neon's five-minute suspend window (reminders 15 min, onboarding SLA daily). While the
   project is on the free plan, production sets both to `0`.
5. **`dev` stays a git branch.** Work merges `dev` → `main` as before. It simply has nowhere to
   deploy to, so a merge is not a release.

## Consequences

**Good**

- One set of credentials, one variable set, one database branch. `ci.yml` drops from 294 lines to
  181, and three GitHub secrets/variables go away.
- The quota that production needs is no longer shared with anything.
- The pollers are the first thing anyone will look at when the bill or the allowance moves again,
  because they are now a named, configurable setting rather than two hard-coded intervals.

**Bad**

- **No deployed environment rehearses a release.** A production deploy is now the first time the
  built artefact runs anywhere but a laptop. The mitigations are the full suite before a push
  (`.husky/pre-push`), the API-before-web ordering, and Railway's healthcheck keeping the previous
  container serving until the new one answers. That is weaker than a dev tier and should be
  stated plainly rather than explained away.
- **Migrations are unrehearsed too.** The boot `migrate deploy` now meets production data having
  met nothing else (IMP-23).
- A second developer, or paying customers, invalidates this. Revisit then: a Neon branch plus a
  Railway environment is an afternoon's work, and this ADR is the thing to supersede.

**Neutral**

- `main` can still be ahead of production. Merge when ready, ship when sure.

## Alternatives considered

| Option | Why not |
|---|---|
| Keep `dev`, upgrade Neon to Launch (~$19/mo) | Buys a tier nobody tests on. If money goes anywhere it should buy production headroom, not a second copy. |
| Keep `dev` on a schema-only Neon branch | Still a second compute on the same allowance, and [[ADR-0006-Dev-Prod-Environments]] already rejected schema-only for `migrate deploy` reasons. |
| Keep `dev`, move it to Railway Postgres | Reintroduces IMP-22 — a different engine from production, so its failures teach nothing. |
| Delete the Neon `dev` branch but keep it for local work | Chosen briefly, then rejected: the branch's compute draws on the same exhausted allowance as production, which is the problem being fixed. Local Postgres costs nothing. |
| Put the pollers behind an external scheduler now | The right end state (IMP-37), but a bigger change than the outage needed. An off switch stops the bleeding today. |

## Related

[[ADR-0004-CI-Gated-Deploys]] · [[ADR-0006-Dev-Prod-Environments]] · [[Deployment-Pipeline]] ·
[[Environment-Setup-Runbook]] · [[Environment-Variables]] · [[Backlog]]
