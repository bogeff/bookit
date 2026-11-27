---
title: Environment Setup Runbook — dev and production
type: resource
status: active
created: 2026-10-16
updated: 2026-11-27
tags: [runbook, deployment, environments, neon, railway, vercel, github]
source:
  - .github/workflows/ci.yml
  - apps/web/vercel.json
  - packages/db/prisma/schema.prisma
  - railway.toml
related:
  - "[[ADR-0006-Dev-Prod-Environments]]"
  - "[[Deployment-Pipeline]]"
  - "[[Environment-Variables]]"
---

# Environment Setup Runbook — dev and production

The dashboard steps the deploy workflow depends on. Code cannot do these.

> [!warning] **Rewritten in part, 2026-11-27 — the dev tier this runbook sets up no longer exists.**
> [[ADR-0010-Single-Production-Environment]] removed it: there is one deployed environment,
> production. The **dev half of every section below is history** — kept because it is the only
> written record of how a second tier was wired, and because re-creating one is the obvious thing
> to want later. Follow the **production** steps only.
>
> Three teardown steps are outstanding and are dashboard work:
> 1. **Railway** → project Calendra → delete the `dev` environment (`14f2bf72-3fd9-4afb-867d-c5e8a2ba5b0f`).
>    That also retires `RAILWAY_TOKEN_DEV`, which was scoped to it.
> 2. **Vercel** → `bookit-web` → remove the **Preview** `NEXT_PUBLIC_API_URL`, and the aliases
>    `calendra-dev.vercel.app`, `bookit-web-git-dev-…`, `bookit-web-git-main-…`. Keep
>    `calendra.mk` and `www.calendra.mk`.
> 3. **Railway** → `calendra-api` → `production` → set `REMINDER_QUEUE_POLL_MINUTES=0` and
>    `ONBOARDING_SLA_POLL_MINUTES=0`.
>
> Already done in code and via API: the dev CI jobs, the three GitHub secrets/variables, and the
> Neon `dev` branch. → [[2026-11-27-single-production-environment]]

> [!warning] Before the first production deploy that includes `directUrl`
> Production's Railway API **must** have `DIRECT_URL` set (step B5), or `prisma migrate deploy`
> fails at boot. The `/health` healthcheck keeps the old container serving in that case, so it
> fails safe — but the release will not go out.

---

## A. Neon — one project, one branch

> The `dev` branch created in step A1 was **deleted on 2026-11-27**. The project holds
> `production` only, and local development uses local Postgres. Steps A1–A2 are history.

1. Open the **production** Neon project → **Branches** → **Create branch**.
   Name `dev`, parent = the production branch (usually `main`), *Current data*.
2. On the new `dev` branch → **Connect**. Copy two strings:
   - **Pooled** (Connection pooling **on**, host contains `-pooler`) → this is `DATABASE_URL`.
   - **Direct** (pooling **off**) → this is `DIRECT_URL`.
   Append `&connect_timeout=15` to both — Neon auto-suspends idle compute and the first
   connection after a sleep can take a few seconds.
3. **Replace the copied customer data with seed data.** The branch is a copy of production, real
   phones and names included. Put the two dev URLs in `packages/db/.env.devbranch` (git-ignored
   by `.env.*`) as `DATABASE_URL=` and `DIRECT_URL=`, and add the seed's four variables to the
   same file — since 2026-10-20 the seed carries no passwords of its own and refuses a
   non-localhost target unless told otherwise (FIX-19):
   ```
   SEED_ADMIN_EMAIL=you@example.com
   SEED_ADMIN_PASSWORD=<generate one>
   SEED_PASSWORD=<generate one>
   SEED_ALLOW_REMOTE=yes
   ```
   Then from `packages/db`:
   ```bash
   node --env-file=.env.devbranch node_modules/prisma/build/index.js migrate reset --force --skip-seed
   node --env-file=.env.devbranch node_modules/ts-node/dist/bin.js prisma/seed.ts
   ```
   Invoking the CLIs through `node` works the same in PowerShell and Git Bash. The seed runs as
   its own command because `migrate reset` shells out to a bare `ts-node`, which is not on `PATH`
   outside a pnpm script (done this way on 2026-10-18).

   `SEED_ALLOW_REMOTE=yes` is required here because the dev branch is not localhost. Keep it in
   `.env.devbranch` only — never in the plain `.env`, which (FIX-20) points at production. The
   seed prints the redacted target host before it writes; read that line.
   > [!danger] Check the host before pressing Enter
   > Every Neon branch has its own `ep-…` endpoint. If that host is production's, this command
   > deletes production. Compare it against the `dev` branch's Connect panel, character by character.

   This also proves the migration history replays from zero. If it fails, stop and log it —
   the migrations do not reproduce the schema.
4. Optional: create a branch per developer (`local-<name>`) for local work, instead of the shared
   `neondb` database every local `.env` points at today (FIX-18).

## B. Railway

1. *(Done 2026-10-20)* The dev environment is named **`dev`** (renamed from `staging`).
   GitHub variable `RAILWAY_DEV_ENVIRONMENT=dev` is set accordingly (step D2).
2. **Dev API variables** (`dev` environment → api service → Variables):

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Neon dev **pooled** |
   | `DIRECT_URL` | Neon dev **direct** |
   | `NODE_ENV` | `production` — otherwise OTP `000000` works for anyone (FIX-01) |
   | `JWT_SECRET`, `JWT_REFRESH_SECRET` | new values, **different from production** |
   | `CORS_ORIGIN` | `https://<dev alias>,http://localhost:3000` (comma-separated, exact) |
   | `API_BASE_URL` | the dev API's public URL |

3. **Generate a public domain** for the dev API (service → Settings → Networking) if it has none.
   Note the URL — Vercel needs it in C1.
4. **Delete the Railway Postgres service** from `dev` once the dev API is healthy on Neon.
5. **Production API variables** — add `DIRECT_URL` = Neon production **direct**, and make sure
   `DATABASE_URL` is production **pooled**. Nothing else changes.
6. **Turn off Railway's own deploys in both environments**: service → Settings → Source →
   disconnect the GitHub repo (or switch auto-deploy off). `railway up` uploads the code from CI,
   so the repo connection is not needed. If this stays on, Railway deploys on push and both gates
   are moot.
7. **Create two project tokens** (Project → Settings → Tokens), one per environment:
   `dev` → GitHub secret `RAILWAY_TOKEN_DEV`; `production` → GitHub secret `RAILWAY_TOKEN`.

## C. Vercel (Hobby: only Production and Preview exist)

> The Preview half of this section is history — there is no preview tier. Set the **Production**
> variables only.

1. Settings → **Environment Variables** → `NEXT_PUBLIC_API_URL`:
   - Edit the existing entry so it applies to **Production only** (the production API).
   - Add a **Preview** entry with **branch = `dev`** → the dev API URL.
   - Add a **Preview** entry with no branch → the dev API URL as well. This is the safety net:
     no preview build can ever be baked against production again (FIX-12).
   Repeat for any other variable whose value should differ between dev and production.
2. Pick a stable dev hostname, e.g. `calendra-dev.vercel.app` → GitHub variable `VERCEL_DEV_ALIAS`.
   CI points it at every new dev deploy.
3. Settings → **Deployment Protection**: Hobby protects previews with Vercel Authentication, so
   the dev alias asks for a Vercel login. Keep it (dev is private) or disable it if testers
   without Vercel accounts need access.
4. Nothing to do for Git: `apps/web/vercel.json` has `git.deploymentEnabled: false`.

## D. GitHub (repo → Settings → Secrets and variables → Actions)

1. **Secrets**: `RAILWAY_TOKEN` (prod), `RAILWAY_TOKEN_DEV`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`,
   `VERCEL_PROJECT_ID`. The two Vercel IDs are in `apps/web/.vercel/project.json` after a local
   `vercel link`.
2. **Variables**: `RAILWAY_SERVICE` (the api service name), `VERCEL_DEV_ALIAS`, and
   `RAILWAY_DEV_ENVIRONMENT` only if the Railway environment is not called `dev`.

## E. First run

> ⏸ Steps 1–2 assume CI runs on a push. **Automatic triggers are paused until 2026-12-01**
> (IMP-38); until then, run `pnpm turbo run test` locally instead and record the numbers in the PR.

1. ~~Push to `dev`.~~ There is no dev deploy. A push runs test + build only — and nothing at all
   while the triggers are paused.
2. Merge `dev` → `main`. **Nothing deploys.**
3. Actions → **CI** → **Run workflow** → branch `main` → type `production` → Run.

---

## Day-to-day

```
feature work ──push──▶ dev ──▶ nothing deploys (no dev tier; CI paused until 1 Dec)
                        │
                        └─ reviewed locally? ──merge──▶ main ──▶ (waits)
                                                          │
                                 Actions → CI → Run workflow → "production"
                                                          ▼
                                             re-test → re-build → API → Web
```

The only rehearsal a release gets is `pnpm turbo run test` on a laptop. That is the cost
[[ADR-0010-Single-Production-Environment]] accepted; it is not a detail to discover during an
incident.

**Rolling back production:** re-running from an older commit is *not* supported — the
dispatch is pinned to `main`. Revert on `main`, then dispatch.

> [!warning] There is no one-click rollback, and a variable change does not redeploy
> This section used to offer Railway's *redeploy previous deployment* as the emergency path.
> It is not available here: step B6 disconnects the service's GitHub source and `railway up`
> uploads a snapshot, so Railway reports `canRedeploy: false` on the live deployment in both
> environments. Verified 2026-10-25 — setting five `dev` variables created **no** deployment at
> all; the change only took effect after re-running the branch's CI run. So **any** variable
> change (a credential rotation, or the two poll variables) needs a deploy to take effect — and
> with the dev tier gone and the automatic triggers paused, that means **dispatching production**. → [[2026-10-25-railway-incident-credential-rotation]], DISC-17

## Related

[[ADR-0010-Single-Production-Environment]] · [[ADR-0006-Dev-Prod-Environments]] ·
[[Deployment-Pipeline]] · [[Environment-Variables]] ·
[[2026-11-27-single-production-environment]]
