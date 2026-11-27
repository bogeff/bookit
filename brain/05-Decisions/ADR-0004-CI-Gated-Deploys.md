---
title: ADR-0004 — CI is the only path to production
type: decision
status: active
decision_status: accepted
decided_on: 2026-08-28
created: 2026-08-28
updated: 2026-10-16
tags: [adr, ci, deployment, infrastructure]
source:
  - .github/workflows/ci.yml
  - apps/web/vercel.json
related:
  - "[[Deployment-Pipeline]]"
  - "[[Testing-Standards]]"
  - "[[System-Architecture]]"
---

# ADR-0004 — CI is the only path to production

> [!note] Amended 2026-10-16 by [[ADR-0006-Dev-Prod-Environments]]
> The gate still holds — every deploy job needs `[test, build]` in the same run. What changed: a
> push to `main` no longer deploys; production needs a manual `workflow_dispatch`, `dev` now
> deploys automatically, and Vercel Git deploys are off for **all** branches, not just `main`.

## Context

Railway and Vercel both deploy on push. GitHub Actions runs on the same git event, in parallel.
None of the three waits for the others, so when CI turned red on `main`, production had already
been deploying for minutes. CI was a *notification*, not a gate.

The evidence was already in the history: `53a0484` (webpack `extensionAlias`) and `2d2045c`
(missing `tsconfig.base.json` in the Docker image) are both repairs to builds that broke *in the
deploy environment*, having passed the local hook — which ran tests but never `build`.

The obvious fix is to gate the **merge**: protect `main`, require green checks, and let
deploy-on-push stay. Then nothing red can reach `main` and the platforms are safe by construction.

**That option does not exist on this account.** `bogeff/bookit` is a private repository under a
personal Free plan, and GitHub states plainly on the ruleset page that rulesets *"won't be
enforced on this private repository until you move to GitHub Team organization account."* A
ruleset can be created; it will not be applied.

## Decision

**Gate the deploy instead of the merge.**

1. Disable auto-deploy for `main` on both platforms — `git.deploymentEnabled.main = false` in
   `apps/web/vercel.json`, and the deploy-trigger setting on the Railway service.
2. Deploy to production **only** from `deploy-api` / `deploy-web` jobs in `ci.yml`, which declare
   `needs: [test, build]` and are guarded to `push` events on `refs/heads/main`.
3. Keep the deploy jobs in the **same workflow** as the tests, so the dependency is a real job
   graph rather than a `workflow_run` handshake between two workflows.
4. Mirror the CI commands in `.husky/pre-push` so the same failures surface before the push.

## Consequences

**Good**

- Enforcement is genuine and plan-independent: with auto-deploy off, a red test makes the deploy
  job *unreachable*. No setting tier can weaken it.
- The gate covers the deploy itself, which is strictly stronger than gating the merge — it also
  catches a direct push to `main`, which branch protection on this plan could not have stopped.
- API-before-web ordering is expressible, so an endpoint exists before the frontend calling it.

**Bad**

- Deploy credentials now live in GitHub secrets, widening the blast radius of a repo compromise.
  They must be scoped to the production environment only and rotated on staff change.
- Vercel's build now runs on GitHub's runners rather than Vercel's, so build minutes move and the
  two environments can drift in Node version or available memory.
- A GitHub Actions outage blocks deploys entirely. The manual escape hatch is a local
  `vercel --prod` / `railway up`, which deliberately requires a human with credentials.
- More moving parts than a branch rule: two CLIs, four secrets, one variable.

**Neutral**

- Deploys are slower — they now wait for the full test and build suite. That is the point.

## Alternatives considered

| Option | Why not |
|---|---|
| GitHub Team org (~$4/mo) for enforceable rulesets | Costs money and gates only the merge; a direct push to `main` by an admin would still deploy. Reconsider if the team grows past one person, where PR review matters independently. |
| Rely on the `pre-push` hook alone | Bypassable with `--no-verify`, and it does not cover pushes from another machine or an agent. |
| Railway "wait for CI" + Vercel deployment checks | Platform-specific, differently capable, and Vercel's checks are a paid feature. Two half-gates rather than one real one. |

## Enforcement in review

Any change that adds a production deploy path must route through `ci.yml` with
`needs: [test, build]`. Re-enabling Git auto-deploy on either platform silently removes the gate —
treat `apps/web/vercel.json` and the Railway deploy trigger as security-relevant configuration.

## Related

[[Deployment-Pipeline]] · [[Testing-Standards]] · [[Backlog]] · [[CLAUDE]]
