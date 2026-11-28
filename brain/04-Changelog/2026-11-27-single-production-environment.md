---
title: One environment — the dev tier removed, and the production database found offline
type: change
status: active
created: 2026-11-27
updated: 2026-11-27
change_type: refactor
scope: ci
commit: —
tags: [ci, deployment, environments, neon, vercel, railway, security, incident, cost]
source:
  - .github/workflows/ci.yml
  - apps/api/src/index.ts
  - apps/api/src/lib/poll-interval.ts
  - apps/api/src/services/reminder.service.ts
  - packages/config/src/booking.ts
  - .env.example
related:
  - "[[ADR-0010-Single-Production-Environment]]"
  - "[[ADR-0006-Dev-Prod-Environments]]"
  - "[[Deployment-Pipeline]]"
  - "[[Environment-Setup-Runbook]]"
  - "[[Environment-Variables]]"
  - "[[2026-10-25-railway-incident-credential-rotation]]"
  - "[[Backlog]]"
---

# One environment — the dev tier removed, and the production database found offline

**Type:** refactor · **Scope:** ci · **Commit:** `—` · **Date:** 2026-11-27

Decision: [[ADR-0010-Single-Production-Environment]]. Closes **FIX-20**. Opens **IMP-37**,
**IMP-38**, **FIX-31**, **FIX-32**.

> **Read this first if you are wondering why production is down.** The Neon project exhausted its
> free-plan allowance on **2026-11-17 08:33 UTC** and every branch has answered HTTP 402 since.
> The allowance resets **2026-12-01**. The decision was to wait for the reset rather than upgrade.

## Why

The owner asked to simplify deployment — no second environment, a clean production only — and to
remove whatever Vercel had flagged as risky. Three separate things turned out to be tangled
together.

## 1. What Vercel actually flagged

Not our configuration. The email, *"Security update for your Vercel team: bogeff's projects"*
(2026-10-22 07:25), says Vercel **disabled the Railway integration** across the platform after
Railway's October 21 environment-variable breach, and asks the account holder to audit
environment-variable writes and rotate anything exposed.

Verified today rather than taken on trust:

- `list_integration_configurations` on team `bogeffs-projects` returns **`[]`** — the integration
  is already gone. Nothing to remove.
- Both `NEXT_PUBLIC_API_URL` variables on `bookit-web` report `securityIssues: []`.
- Vercel's Security Review API returns **404** for this team: not on the plan, so there is no
  findings list to work through.

The audit the email asks for was already done on 2026-10-25 and found zero events from any
Railway principal → [[2026-10-25-railway-incident-credential-rotation]]. **The outstanding half
is still outstanding**: production JWT secrets and the Neon production password have never been
rotated.

## 2. The production database has been offline for ten days

Found while repointing the local `.env` files. `prisma migrate status` reached the right host and
came back:

```
ERROR: Your account or project has exceeded the quota. Upgrade your plan to increase limits.
```

Confirmed against the **production** branch directly — `run_sql` on `br-wispy-hill-algpviv4`
returns **HTTP 402** with the same message. So this is not a dev-branch limit.

What it looks like from outside:

| Endpoint | Result |
|---|---|
| `GET /health` | **200** `{"status":"ok"}` — never touches the database |
| `GET /api/v1/public/businesses/search?q=a` | **500** `INTERNAL_ERROR` |
| `GET /api/v1/public/homepage-config` | **500** `INTERNAL_ERROR` |

That gap is why nobody noticed: the only thing anyone watches is the one endpoint that cannot
fail. Railway's healthcheck is `/health` too, so the container is "healthy" throughout.

**The timeline, from the Neon operations log:**

| When (UTC) | What |
|---|---|
| 2026-11-01 00:00 | Consumption period opens |
| …until 2026-11-17 | **425 active hours inside a 392-hour window** — more wall-clock than the period holds, so two computes, and the dev one never sleeping |
| 2026-11-17 08:28 | Last `start_compute` on production |
| **2026-11-17 08:33** | Last `suspend_compute`. Nothing since — quota exhausted |
| 2026-11-17 08:46 | Dev compute suspended |
| 2026-11-18 08:50 / 08:55 | Both branches archived, then `tenant_detach` |
| 2026-12-01 00:00 | Period resets |

**The cause is the dev tier's reminder poll, not production's.** Corrected 2026-11-27 — see
*Correction* below for the first, wrong version of this paragraph.

`REMINDER_QUEUE_POLL_MINUTES` is **5** and Neon suspends an idle compute after **five minutes**,
so wherever that worker runs the compute never sleeps. It runs on `dev` and **not** on production:
the reminder worker arrived in `b6444cd`, which is **not** an ancestor of production's deployed
commit `fd3e950` (checked with `git merge-base --is-ancestor`). `fd3e950`'s `index.ts` wires only
`checkOnboardingSLA()`, hourly.

The Neon operations log shows exactly that split, and it is the evidence that settles it:

| | Poller it runs | Compute signature in the ops log | Nov 1–17 |
|---|---|---|---|
| production (`fd3e950`) | hourly SLA check only | `start_compute` :28 → `suspend_compute` :33, every hour | ~5 min/hour ≈ **34 h** |
| dev (`dev` branch) | 5-min reminder poll | no suspend at all | 24 h/day ≈ **408 h** |

34 + 408 ≈ 442 against the 425 active hours Neon billed, so **the dev tier was roughly 90% of the
consumption**.

**The mechanism is the shared *project* allowance.** Corrected 2026-11-28 — this note first said
"the allowance is per account", which is wrong and would send a reader looking for the fix in the
wrong place. Neon's Free plan gives **100 CU-hours per project per month**
([neon.com/pricing](https://neon.com/pricing): *"Compute: 100 CU-hours/project"*, and *"Most limits
are per project. Running out of CU-hours … suspends compute until the next billing period"*). The
figures settle it:

| | CU-hours, 1–17 Nov | Share |
|---|---|---|
| Calendra **project** | **110.2** (`compute_time_seconds` 396,769) | over the 100 limit |
| └ `dev` branch (~408 active h × 0.25 CU) | ~102 | **~92%** |
| └ `production` branch (~34 active h × 0.25 CU) | ~8.5 | ~8% |

Both branches live in **one project** and share its 100 CU-hours, so dev's poll exhausted the
project's allowance and every compute in it was suspended — production's included. The account was
never the unit: two other projects in the same account, **ElevateELD** and **Babylon**, kept
running throughout, and each carries its own `quota_reset_at` of 2026-12-01T00:00:00Z.

The practical consequence is the opposite of what "per account" implies: **a second Neon project
is the safe shape for a second environment**, not a second branch. Free allows 100 projects at no
cost, each with its own allowance, so a dev tier in its own project cannot do this to production.
Recorded against FEAT-33.

Two consequences, both the opposite of what this note first said:

1. **Deleting the dev branch removed most of the burn, not half.** Production alone is ~60 active
   hours a month, comfortably inside the allowance.
2. **The next deploy is the risk, not the fix.** `ca1acee` onwards wires
   `startReminderWorker(REMINDER_QUEUE_POLL_MINUTES)`, so the next production release is the first
   time that five-minute poller reaches production at all. Setting both variables to `0` *before*
   deploying is therefore load-bearing, not hygiene.

## 3. What changed

**The dev tier is gone** (decision and rejected alternatives: [[ADR-0010-Single-Production-Environment]]).

| Where | Before | After |
|---|---|---|
| `ci.yml` | 280 lines, 4 deploy jobs | **194 lines**, 2 deploy jobs — `deploy-dev-api` and `deploy-dev-web` removed |
| GitHub secrets | + `RAILWAY_TOKEN_DEV` | **deleted** |
| GitHub variables | + `RAILWAY_DEV_ENVIRONMENT`, `VERCEL_DEV_ALIAS` | **both deleted** |
| Neon | branches `production`, `dev` | **`production` only** — `br-morning-art-ale523vx` deleted |
| Local `.env` × 4 | pointed at the **production** endpoint | `postgresql://…@localhost:5432/bookit` |

**The pollers can now be switched off.** New helper `pollMinutes()`
(`apps/api/src/lib/poll-interval.ts`, 8 tests) reads an interval from the environment; `0` means
no timer and no query at all, and `startReminderWorker()` refuses a non-positive interval in its
own right (2 more tests). Defaults moved clear of the suspend window:
`REMINDER_QUEUE_POLL_MINUTES` **5 → 15**, and a new `ONBOARDING_SLA_POLL_MINUTES` defaults to
**1440** — the thing it checks is a deadline measured in days, so hourly was never needed.

**On the free plan, production must set both to `0` — and must do so before the next deploy, not
after.** Production has never run the reminder worker; the next release introduces it. A
15-minute poll would hold the compute open a third of the time, which the allowance will not
carry on top of everything else. Nothing is lost by switching it off: no SMS provider is
configured on any environment (IMP-32), so no reminder can be delivered either way — and per the
warning in [[CLAUDE]], a drain without a provider marks rows sent while sending nothing, so
**off is the safer state**.

**CI is paused until 2026-12-01.** The `push` and `pull_request` triggers are commented out to
stop spending Actions minutes; `workflow_dispatch` remains, so a production release still works.
The gate until then is local: `.husky/pre-push` runs the full suite, and each PR carries that
run's numbers. Restoring it is two uncommented lines → **IMP-38**.

**The vault moved into the repo** at `brain/`, and is committed with this change. It used to live
at `C:\Users\WFH VM\Desktop\Calendra_brain`, outside git — which is why `.husky/pre-push` could
only *warn* about missing documentation. All 78 files were scanned for credentials before the
first commit: the only matches are `user:password@localhost` placeholders in
[[Environment-Variables]] and FIX-30's own description of the exposure. `brain/.obsidian/workspace.json`
is gitignored as local UI state.

## Correction, same day

**The cause was mis-attributed in the first version of this note**, and the evidence to disprove it
was already in the note. It said two in-process pollers had held two computes awake, production's
included. Production's deployed commit `fd3e950` predates the reminder worker (`b6444cd`) and runs
only the hourly SLA check — which is precisely the `start :28 / suspend :33` hourly cycle the
timeline above records for production. That hourly signature contradicts a five-minute poll, it was
read and noted while writing this, and it was not followed up. The dev tier was ~90% of the bill;
the corrected account is in *The cause* above. What changes in practice: deleting the dev branch
was most of the remedy, and the next production deploy is the moment of risk rather than the
remedy.


The first version of this note, and the commit message of `37e4eeb`, both said `ci.yml` went from
**294 lines to 181**. Measured properly with `git show 37e4eeb^:.github/workflows/ci.yml | wc -l`,
it went from **280 to 194**: 181 was the count before the CI-pause banner was added to the same
file, and 280 — not 294 — was the original. The shape of the change is unaffected (two deploy jobs
and ~86 lines gone), but the commit message is wrong where it cannot be edited, so the number to
trust is the one here. This is the `grep the vault when you change a value` rule applied to a
value this note introduced.

## Verification

- `pnpm turbo run test` — **4/4 tasks, 62 files, 1,242 tests, all passing**: `@bookit/utils` 201,
  `@bookit/api` 546, `@bookit/ui` 84, `@bookit/web` 411.
- `ci.yml` parsed with `js-yaml`: triggers `{workflow_dispatch}`, jobs `test`, `build`,
  `deploy-prod-api`, `deploy-prod-web`; `deploy-prod-web` still `needs: [test, build, deploy-prod-api]`.
- `gh secret list` / `gh variable list` — no dev entries remain.
- Production CORS probed before touching anything: `Origin: https://calendra-dev.vercel.app` gets
  **no** `access-control-allow-origin` header, only `https://calendra.mk` does. So the dev alias
  was never in the production allowlist, and releasing the hostname creates no CORS exposure.
- `grep` for `neon.tech` across the repo: the four local `.env` files are clean. Three gitignored
  files still hold Neon hosts → FIX-31, FIX-32.

## Still to do — and three of them are the owner's

The MCP servers available here cannot delete a Vercel environment variable, a Vercel alias, or a
Railway environment, and no CLI is authenticated on this machine. These are dashboard steps:

1. **Railway** → project Calendra → delete the **`dev`** environment
   (`14f2bf72-3fd9-4afb-867d-c5e8a2ba5b0f`). Deleting it also retires the leaked-era
   `RAILWAY_TOKEN_DEV`, which was environment-scoped.
2. **Vercel** → `bookit-web` → Settings → Environment Variables → remove the **Preview**
   `NEXT_PUBLIC_API_URL`; then Deployments/Domains → remove the aliases `calendra-dev.vercel.app`,
   `bookit-web-git-dev-bogeffs-projects.vercel.app`,
   `bookit-web-git-main-bogeffs-projects.vercel.app`. Leave `calendra.mk` and `www.calendra.mk`.
3. **Railway** → `calendra-api` → `production` variables → set
   `REMINDER_QUEUE_POLL_MINUTES=0` and `ONBOARDING_SLA_POLL_MINUTES=0`. Per DISC-17 a variable
   change triggers no redeploy, so this takes effect on the next dispatched release.
4. Production credential rotation, still open from the October incident.

## Related

[[ADR-0010-Single-Production-Environment]] · [[Deployment-Pipeline]] ·
[[Environment-Setup-Runbook]] · [[Environment-Variables]] ·
[[2026-10-25-railway-incident-credential-rotation]] · [[Backlog]]
