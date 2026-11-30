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
>
> **Step 3 above is one part of a sequence that has to be run in order.** The database is
> quota-blocked until 2026-12-01, the poll variables are inert until the fix is deployed, and a
> deploy attempted before the reset dies on the boot migration. → **§F below**, before anything
> else.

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

## F. Recovery — 2026-12-01, when the Neon allowance resets

> **Production comes back on its own at the reset. Nobody needs to do anything for that.** What
> emptied the allowance was the dev tier's compute, and the dev branch is gone, so production's
> own ~60 active hours a month sit inside the allowance. The reset lifts the 402, the running
> container reconnects (Prisma reconnects lazily — `index.ts` relies on it), and the 500s stop.
>
> **So this section is not a recovery procedure. It is the prevention and the backlog of pending
> work**, which happen to be due around the same date. Nothing below gates the database coming
> back. Read it before the next *deploy*, not before the reset.
> Background: [[2026-11-27-single-production-environment]].
>
> *Framed as a recovery sequence when first written, on a diagnosis that had production polling
> every five minutes. It never did — see § "Deleting the dev branch was most of the fix" below.
> Corrected 2026-11-27.*

### Where things stand until then

The Neon project exhausted its `free_v3` allowance at **2026-11-17 08:33 UTC** and every branch
answers **HTTP 402**. `calendra.mk` serves, `GET /health` returns 200 — it never queries — and
every database-backed endpoint returns 500. The consumption period ends **2026-12-01T00:00:00Z**.
The decision was to wait for the reset rather than upgrade ([[ADR-0010-Single-Production-Environment]]).

### Two findings that change the order

**1. The off switch is not in the deployed build — and production does not need it to come back.**
Production runs the **2026-10-20** image, commit `fd3e950`. Verified with
`git show fd3e950:apps/api/src/index.ts`: it has **no reminder worker at all** (`b6444cd` is not an
ancestor of it) and wires only the hourly `checkOnboardingSLA()`. Nothing in it reads
`process.env` for an interval either, so setting `REMINDER_QUEUE_POLL_MINUTES=0` on Railway today
changes **nothing** — that variable is first read by code from `37e4eeb` onwards, which is not
deployed.

Both halves matter, in opposite directions. Production's hourly timer is cheap (~60 active hours a
month), so on 1 December it resumes inside the allowance and the outage does not recur. But the
moment a release from `ca1acee` or later reaches production, it brings
`startReminderWorker(REMINDER_QUEUE_POLL_MINUTES)` at its five-minute default with it — and
**that** is when the variables stop being inert and start being the only thing standing between
production and dev's behaviour.

*An earlier version of this finding cited `37e4eeb^` as production's build and concluded the
container "resumes polling every five minutes". Wrong on both counts; `37e4eeb^` is a `dev`
ancestor, not what is deployed.*

**2. A deploy before the reset will fail.** `Dockerfile:23` is
`CMD pnpm --filter @bookit/db run db:migrate:deploy && node apps/api/dist/index.js` — migrations
run **before** the server starts. Against a 402 database `migrate deploy` fails, the `&&`
short-circuits, the process never starts, `restartPolicyMaxRetries = 3` exhausts and the service
dies. The `/health` healthcheck then keeps the previous container serving, so it fails safe — but
the release does not go out, and the attempt is wasted. **Do not dispatch production before the
reset.**

### Deleting the dev branch was most of the fix — and the deploy is the risk

Corrected 2026-11-27, having first been written the other way round.

Production's deployed commit `fd3e950` **predates the reminder worker** (`b6444cd` is not an
ancestor of it) and wires only the hourly `checkOnboardingSLA()`. Its compute therefore woke for
about five minutes an hour — the `start :28 / suspend :33` cycle in the Neon ops log — roughly
**34 active hours** over 1–17 November. The dev compute, running the five-minute reminder poll,
never slept: about **408 hours**. Against the 425 hours Neon billed, **dev was ~90% of the
consumption** — ~102 of 110.2 CU-hours against a limit of 100.

**The unit is the project, not the account.** Neon's Free plan gives 100 CU-hours *per project*,
and both branches shared Calendra's. That is why dev's poll suspended production's compute, and
why two other projects in the same account never stopped. Corrected 2026-11-28; "per account" was
wrong here and pointed at the wrong fix.

So: **production alone is ~15 CU-hours a month against a 100 limit — about 15% — and sits
comfortably inside the allowance.**
Deleting the dev branch was the substance of the remedy, and the outage should not recur on the
current image.

**The deploy is the moment of risk, not the remedy.** Everything from `ca1acee` onwards wires
`startReminderWorker(REMINDER_QUEUE_POLL_MINUTES)` with its five-minute default, so the next
production release is the **first time that poller reaches production at all**. That is why step 1
below is set-the-variables-first and why it is load-bearing rather than hygiene: deploy without
them and production starts behaving the way dev did.

### Step 0 — GitHub Actions must be able to run at all

> 🔴 **Actions is billing-blocked on this account.** Verified 2026-11-27 against run
> `46069918159`: *"The job was not started because recent account payments have failed or your
> spending limit needs to be increased. Please check the 'Billing & plans' section in your
> settings."* The `Test` job never started (3 s); every downstream job stayed queued. → **FIX-35**

**This gates deploying, not the database coming back.** [[ADR-0004-CI-Gated-Deploys]] and
[[ADR-0010-Single-Production-Environment]] make `workflow_dispatch` the only route to production,
so while Actions is blocked **nothing can ship** — step 2 below cannot be attempted, nor can the
three preconditions in [[CLAUDE]] §5. **Nobody should wait on it for production to return**: that
happens at the reset regardless. `.husky/pre-push` is the only gate still running, so the
green-CI half of the Definition of Done is unverifiable for every change until this clears.

What it actually holds up: the poller off switch (which must ship before it is needed, per finding
1), the unapplied `password_reset_tokens` migration — so self-service password reset stays broken
in production — and every fix queued behind them. **And if the cause is a failed payment rather
than spent minutes, 1 December fixes Neon and leaves Actions blocked.**

**It now also holds up a security fix, and that puts a date on this.** FIX-37's code half is fixed
on `dev` (`97d53b3`) and cannot reach production without a deploy. Production's build still writes
plaintext OTP codes and self-cancel tokens to `notification_logs` — it just cannot write anything
while the database is down. **At the Neon reset on 2026-12-01 it starts writing them again**,
unless the fix has shipped by then. So this is not "CI is blocked, releases are late": it is a
credential leak that resumes on a known date, and the only thing that stops it is a deploy that
billing currently forbids. **Three days.**

Owner's action: **GitHub → Settings → Billing & plans** (`github.com/settings/billing`). The
annotation names two causes that do not resolve the same way, so the first job is telling them
apart. **Two minutes, three things to look at:**

| Look for | Means | Resolves by |
|---|---|---|
| A red banner — *"unable to process your payment"*, *"payment failed"* | **Failed payment** | Updating the card. **Waiting does nothing** |
| **Actions minutes** at or over the included allowance (2,000/month for a private repo on Free) | **Spent minutes** | The billing cycle rolling over |
| **Spending limit** at `$0` (the default) with minutes exhausted | Jobs are refused rather than billed | Raising it above `$0` — immediate, and costs per minute |

Spent minutes and a `$0` limit are the same situation seen from two sides: the allowance is gone
and nothing may be billed, so jobs are refused. Either wait for the reset or raise the limit.

**Checked from here, so nobody repeats it:** `gh api user/settings/billing/actions` returns 404
because the local token carries `gist, read:org, repo, workflow` and **not** `user`, which that
endpoint requires. So the CLI cannot answer this; it has to be read in the UI. What the CLI *can*
rule out: `gh api repos/bogeff/bookit/actions/permissions` returns
`{"enabled": true, "allowed_actions": "all"}`, so **Actions is not disabled at the repository
level** — the block is at the account billing layer, not a setting someone toggled. Note that
`bookit` being **private** is why minutes are metered at all; public repositories get them free.

> **Do not pay for minutes on account of FIX-37 alone.** The leak resumes at the reset, but only
> for OTPs somebody actually requests — and **IMP-32** means no customer can complete a booking
> anyway, since no SMS provider is configured. Pre-launch, that is a trickle, not a breach in
> progress. If it is spent minutes, waiting for the reset and deploying shortly after is
> proportionate. If it is a failed payment, fix it regardless: that blocks every release
> indefinitely, which is the larger problem.

It **may** be the same 1 December boundary as the Neon reset, which would be two monthly cycles
coinciding rather than one cause: the instruction to pause CI "until 1st of December" was given on
2026-11-27, and a note in the Babylon repository from 2026-11-25 already recorded Actions
stopping. Do not plan on it — confirm in Billing & plans.

While it is blocked, **IMP-38 is moot**: restoring the `push` / `pull_request` triggers would only
queue runs that cannot start. Clear the billing first, then restore the triggers.

### The pre-deploy gate — one irreversible thing

**The next release can destroy the reminder queue, permanently, and it is the same release that
carries the poller trap.** Verified in code 2026-11-27:

- `TwilioTransport.send()` (`notification.service.ts:18`) `console.warn`s and **returns** when any
  of the three `TWILIO_*` variables is missing — it does not throw. So `sendSms()` resolves and
  the caller records a success. `CustomGatewayTransport` behaves the same way.
- `drainReminderQueue()` writes `sentAt` **first**, as its concurrency claim
  (`reminder.service.ts:29–30`), and only then evaluates `skipReason()`. So a claimed row is
  consumed whether or not anything is sent, and a row marked `sentAt` is never retried.
- Production's `fd3e950` has no reminder worker, so **nothing is draining today** and the queue has
  been accumulating since the public booking flow shipped.

Put together: a release from `ca1acee` onward, with the worker running and no SMS provider
configured (**IMP-32**), marks the entire accumulated backlog as sent while delivering nothing.
There is no recovery — `sentAt` is the only record that a reminder was handled.

**The gate, stated as an invariant rather than a checklist:**

> `REMINDER_QUEUE_POLL_MINUTES > 0` requires **both** a configured SMS provider (IMP-32) **and** a
> retry path for failed sends (FIX-36). Always, not just on this deploy.

Which is satisfied today by the same single action as the quota problem — **set it to `0`** — so
neither is a precondition of the next deploy, provided the variable is `0` before the release goes
out. The invariant binds afterwards: whoever later turns the worker on must have both in place
first, or reminders are eaten from the moment they do.

**Two different mechanisms lose a reminder, and configuring a provider fixes only one.** Both end
with a row marked `sentAt` and nothing delivered, which is why they are easy to conflate:

| | What happens | Fixed by |
|---|---|---|
| **IMP-32** — no provider | `TwilioTransport.send()` warns and returns, so `sendSms()` reports success. **No attempt is ever made.** | configuring a provider |
| **FIX-36** — `sentAt` is overloaded | An attempt is made and fails. `sendSms()` swallows the throw at `notification.service.ts:94` and ends `return status === "sent"` at `:113` — **false, not an exception**. The drain only counts it (`reminder.service.ts:77–78`) and **nothing resets `sentAt`**; the single write is `:57`. The row's claim is byte-identical to a success, so the next poll cannot see it. | a retry path |

FIX-36 fires on a Twilio 4xx/5xx or a network blip. It can also fire on **a missing template for
the locale** — `sendSms()` looks the template up at `notification.service.ts:80` and returns false
at `:83`, before the transport
is reached, and a working provider would then lose those reminders exactly as a transport failure
would.

**That third trigger is latent today, and worth understanding rather than chasing.** All three
locales carry `BOOKING_REMINDER` (`sms.ts:27`, `:45`, `:63`), and the drain calls
`sendSms(phone, "BOOKING_REMINDER", {…})` at `reminder.service.ts:70` with **no locale argument**,
so it always takes the `"mk"` default at `notification.service.ts:78`. It goes live if a fourth
locale or a new template key arrives without that entry — or if someone makes the drain
locale-aware against an incomplete set. Note that making it locale-aware is otherwise exactly the
right change, which is what makes this a trap laid for a sensible future edit rather than a bug
sitting in the code today. The root cause is that `sentAt` is both the concurrency claim and the delivery
record, and those are different facts: a failure has nowhere to be written. `result.failed` is
counted and reaches exactly one place — a `console.log` at `reminder.service.ts:145`. Nothing
persists it, retries it or alerts on it, so a lost reminder is visible only to whoever is reading
container logs at the time.

The skip path, by contrast, is correct: all five skip reasons are terminal (cancelled, completed,
no_phone, in_the_past, opted_out), so consuming those rows is intended — the `in_the_past` rule
depends on it.

The other two items often listed alongside these are **not** gates, and it is worth being exact:
the `password_reset_tokens` migration is applied *by* the deploy at container boot, so it is a
consequence to watch (IMP-23), not a precondition; and the outstanding credential rotation is
independent — it belongs in the same window only because a rotation also needs a deploy to take
effect (DISC-17), which saves a release.

*The queue-destruction half of this gate was identified by a concurrent session, which also
verified the transports; the refinement that `0` alone satisfies it is from checking that
`startReminderWorker()` returns early on a non-positive interval.*

### The order that works

1. **Set the variables first.** Railway → `calendra-api` → `production` → Variables:
   `REMINDER_QUEUE_POLL_MINUTES=0` and `ONBOARDING_SLA_POLL_MINUTES=0`. They are inert until step 2
   ships, and that is the point — they must already be in place so the **new** container boots with
   both workers off. Per **DISC-17** a variable change triggers no redeploy, so nothing happens yet.
2. **Dispatch production**, once `origin/main` carries the poll fix: Actions → **CI** →
   **Run workflow** → branch `main` → type `production`. Boot applies the
   `20261020000000_add_password_reset_tokens` migration, which has never run against any database.
   It is additive, but this is **IMP-23** in practice — an unattended migration with nothing
   rehearsing it, now that there is no second tier. Watch the deploy logs rather than walking away.
3. **Verify, in this order.** `GET /health` → `database.state` should read `ok` (that block is new
   in `ba90e26`); `GET /health/ready` → 200 `ready`; then one real read, e.g.
   `GET /api/v1/public/homepage-config`, which returned 500 throughout the outage. A green
   `/health` alone proves only that the process is up — that is what hid the outage for ten days.
4. **Rotate the credentials still outstanding from October** — production JWT secrets and the Neon
   `neondb_owner` password, both untouched since the Railway incident
   ([[2026-10-25-railway-incident-credential-rotation]], **FIX-30**). A rotation also needs a
   deploy to take effect (DISC-17), so doing it in the same window as step 2 saves a release.

### Also waiting on a reachable database — the first healthy day is more than the reset

**FIX-37, P1: `notification_logs.payload` holds OTP codes and self-cancel tokens in plaintext.**
Independent of the deploy, and it cannot be cleaned up until the database answers, so it queues
behind 1 December alongside everything else here. Verified in source 2026-11-27:

- `otp.service.ts:31` bcrypt-hashes the code into `otp_codes` — and `:39` then hands the **plain**
  code to `sendSms(phone, "OTP_VERIFY", { code, … })`.
- `notification.service.ts:105` writes `payload: { message, vars }` — inside the
  `notificationLog.create` at `:100–108`, which runs on **every attempt** — so the same code lands
  in clear as `vars.code` *and* inside the rendered message.
- `NotificationLog` has `@@index([recipient])` (`schema.prisma:636`), so rows are queryable by
  phone number.
- OTP is the authentication mechanism for the public booking flow, which makes this booking
  takeover rather than an information leak.

**It is not latent and IMP-32 does not protect it.** The row is written per *attempt*, and an
unconfigured transport returns without throwing (FIX-27), so `status` records `sent` and the row
is written regardless. Every OTP requested in production wrote its plaintext code there for as long
as the booking flow was live.

**But nothing has been written since 2026-11-17, and the set is frozen.** `otp.service.ts:34`
creates the `otpCode` row **before** `:39` calls `sendSms`, so with the database answering 402 the
create throws, the request 500s, and `sendSms` is never reached — no `notification_logs` row. (Had
it been reached, the `notificationLog.create` is `.catch`-swallowed anyway.) So the purge target is
fixed at its 17 November size and its scope is knowable now rather than at deploy time. The row
count itself is still unverifiable until the database answers.

**Three templates carry a credential, not two.** `OTP_VERIFY` → `{{code}}`; `BOOKING_CONFIRMED` →
`{{bookingToken}}`, which is `@unique` on `Booking` (`schema.prisma:366`) and is the customer's
self-cancel credential; and **`BOOKING_REMINDER` → `{{cancelUrl}}`**, which is
`` `${webBaseUrl()}/cancel/${token}` `` (`reminder.service.ts:118–120`) — the same token inside a
URL, passed as `vars.cancelUrl` at `:74`. A purge scoped to the first two would leave the token
exposed in reminder rows. Production has none of those **yet**, because `fd3e950` runs no reminder
worker — but the first release that starts the worker also starts writing them, which puts this on
the same deploy as the gate above.

Remediation is two parts, in order, and **the first has landed**:

1. ✅ **Stop writing `payload`** — `97d53b3` on `dev`. The application no longer writes the column,
   and the column was made **nullable rather than dropped** (`migrations/20261128000000_notification_log_payload_nullable`)
   so the purge stays a deliberate, template-scoped data operation instead of a side effect of a
   schema change, and so the migration stays reversible. Nothing has ever read the column.
2. ⬜ **Purge what is already stored**, scoped by `template` and covering **all three**
   credential-bearing templates. Needs a reachable database, so this is the half that waits for
   1 December.

> ⚠️ **Part 1 is fixed in code, not in production — and that gives this a date.** Production runs
> `fd3e950`, which still writes `payload` on every OTP attempt. Nothing is being written while the
> database is down, so the exposure is **frozen, not growing**. But `quota_reset_at` is
> **2026-12-01T00:00:00Z**: at the reset, OTP requests start succeeding again and production
> resumes writing plaintext codes — unless `97d53b3` has shipped first. The release is blocked by
> **FIX-35** (step 0), so the order is: **clear billing → deploy → then purge.** The deploy half
> has a deadline of 1 December; the purge waits for the database either way.

**What is actually at risk in the rows already stored** — it is not the codes. Every OTP in that
table is long past its 10-minute `OTP_TTL_MINUTES`, so that risk is spent. The **self-cancel
tokens are not**: `booking.service.ts:75` is `crypto.randomBytes(6).toString("hex")`, stored at
`:88`, and looked up directly at `:128` (`where: { bookingToken: token }`) with **no expiry field
anywhere** — `schema.prisma:366` is `bookingToken String? @unique` with no companion column. So
every token for an appointment still in the future is live. **The purge is about tokens, not
codes.**

**The defect is the plaintext copy, not guessability.** Worth stating because "no expiry, direct
lookup, 6 bytes" sounds weak and isn't: 48 bits is 2.81 × 10¹⁴, so sweeping it at 1,000 req/s
takes **~8,900 years**, and landing on *any* of ~10,000 live tokens still averages **~326 days** of
sustained flooding (computed, not estimated). The token is a secret purely because nobody can see
it — which is exactly what `payload` broke. Overstating it as a brute-force hole would invite a
reader to check the arithmetic, find the entropy ample, and discount the rest of this section.

For completeness, and as defence in depth rather than an open door: `DELETE /bookings/:token`
(`public.routes.ts:633`) is the **only state-changing public route with no rate limiter** — the
other four (`:283`, `:322`, `:370`, `:507`) all have one. That buys unbounded *attempts* against a
token obtained some other way (these `payload` rows being the obvious source, which is the real
link between the two findings), and a cheap DoS, since every call is an indexed lookup against a
scale-to-zero compute — the same shape that caused IMP-37. → **IMP-40**, P2, and IMP-01 applies,
since the existing limiters are in-process and per-instance.

> **Two different things are called `bookingToken`, with opposite risk profiles.** The one above is
> the unexpiring self-cancel credential on `Booking`. The other, at `public.routes.ts:345`, is a
> **short-lived JWT** signed as proof-of-OTP for creating a booking, with
> `expiresIn: BOOKING_TOKEN_TTL_MINUTES` (15). `BOOKING_CONFIRMED` and `BOOKING_REMINDER` carry the
> **first**. Easy to conflate, and conflating them would make this look self-limiting when it is
> not.

→ **FIX-37**, and a stated prerequisite of ADR-0011, since there is no point designing erasure
around a table that should not hold these values at all.

### What this does not fix

The outage is not the only thing between here and a usable production. Still open, and none of it
is about having one environment: **IMP-32** (no SMS provider anywhere, so no customer can complete
an OTP booking — *blocks launch*), **FIX-26** (`R2_PUBLIC_URL` unset, so every logo upload lands on
a disk Railway wipes), **FIX-27** (the unconfigured SMS transport logs the OTP and the phone
number in plaintext), **IMP-33** (no Neon IP allow list, neither branch protected), **IMP-38**
(restore CI's paused `push`/`pull_request` triggers — due the same day as this procedure) and
**IMP-39** (nothing is watching `/health/ready` yet, which is why ten days passed unnoticed) and
**FIX-35** (GitHub Actions is billing-blocked, so there is currently no route to production at
all — step 0 above).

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
[[2026-11-27-health-reports-database-reachability]] ·
[[Deployment-Pipeline]] · [[Environment-Variables]] ·
[[2026-11-27-single-production-environment]]
