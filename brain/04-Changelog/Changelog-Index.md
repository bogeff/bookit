---
title: Changelog Index
type: change
status: active
created: 2026-07-27
updated: 2026-12-01
tags: [changelog, moc]
source: []
related: ["[[Change-Logging-Protocol]]", "[[Overview]]"]
---

# Changelog Index

Every change to Calendra, newest first. **Add a row here whenever you add a note to
`04-Changelog/`.** Format rules: [[Change-Logging-Protocol]].

> Looking for what's *coming* rather than what happened? That's [[Backlog]].

## 2026

| Date | Change | Type | Scope | Commit |
|---|---|---|---|---|
| 2026-12-01 | **`main` brought level with `dev`** — fast-forward `ca1acee` → `b36943d`, **38 commits**: everything since 26 October, including the health/readiness split, the single-production-environment refactor, the customer-phone normalisation, the `notification_logs` credential fix, the self-cancel rate limit, and today's FEAT-63 and FIX-38. Pushed as `dev:main` rather than by checking `main` out, because the working copy is shared with concurrent sessions (R6) and a branch switch would have moved the tree under them. **Nothing deployed** — a push to `main` fires no workflow (both automatic triggers are still commented out, IMP-38) and auto-deploy is off on Railway and Vercel, so this *stages* a release rather than making one. **And no release is currently possible:** Actions is still billing-blocked (**FIX-35**) — no successful run since 2026-10-28, and `46069918159` on 2026-11-27 failed in 3s with every job, `test` included, never started. Since `deploy-prod-api` declares `needs: [test, build]`, the deploy is **unreachable rather than merely ungated**. Two consequences of this release to hold onto when it does go: production still runs its **2026-10-20** image, so it is three weeks behind even the old `main`; and two migrations are pending — `20261020000000_add_password_reset_tokens` and `20261128000000_notification_log_payload_nullable` — which apply **at container boot**, not in CI, because `Dockerfile:23` runs `db:migrate:deploy` inside the start command. A failing migration therefore means the container does not start, and nothing rehearses it (ADR-0010). `REMINDER_QUEUE_POLL_MINUTES=0` and `ONBOARDING_SLA_POLL_MINUTES=0` were set on Railway production first (DISC-26), so this release cannot start the reminder worker or drain the backlog with no SMS provider (FIX-37, IMP-32) | chore | ci | `b36943d` |
| 2026-12-01 | [[2026-12-01-allowlisted-demo-otp]] — **an allowlisted demo OTP, and the web confirm step stops hardcoding `000000`.** Asked whether the OTP code was hardcoded in production: it is not — `123456` is test-only and production's FIX-01 guards hold (`OTP_DEV_BYPASS` unset, `NODE_ENV` set). But the **web client** had its own hardcoded check nobody had recorded: `ConfirmBooking.tsx:184` rejected every code except `000000` *in the browser*, and on a failed server verify posted the booking with a literal `"mock-booking-token"`. The API refused that token, so a dead end rather than an auth bypass — but public booking was **non-functional in production in both directions**, and the in-code comment claiming it was "already catalogued as a P1 fix" was wrong (only the closed FIX-01 existed). Both halves removed; the API is now the only authority on a code. In place of the hardcoded `123456` originally asked for, a **second** bypass bounded by an allowlist: `DEMO_OTP_CODE` + `DEMO_OTP_PHONES`, both required, allowed in production precisely because knowing the code cannot verify an unlisted number — the allowlist is the control, not the six digits. Every misconfiguration fails closed, and the boot warning counts the numbers rather than printing them (FIX-27, FIX-37). +24 tests — `otp.service.ts` to 100% branches, and the **first 7 for `ConfirmBooking.tsx`**, which had none, mutation-checked in both directions (the old gate fails 4, the old fallback token fails the other 3); api 637 → 654, web 411 → 418, 4/4 tasks, 1,357 total. **Found on the way: DISC-26** — production sets neither poll variable despite [[CLAUDE]] and `.env.example` saying it must, so the next release starts a 15-minute poller on the free-tier Neon compute whose allowance reset today. Nothing committed or deployed (FEAT-63, FIX-38) | feature | api, web | `—` |
| 2026-11-28 | **The self-cancel endpoint gets a rate limiter** — `DELETE /public/bookings/:token` was the only state-changing public route with none; `/otp/send`, `/otp/verify`, `/bookings` and `/bookings/deposit` all had one. Now `cancelBookingLimiter`, 20 per 15 min per IP. **Deliberately not written up as closing a brute-force hole, because it was not one:** the token is 6 random bytes (48 bits), so a full sweep at 1,000 req/s is ~8,900 years and hitting any of ~10,000 live tokens averages ~325 days. What the gap left was unbounded *attempts* against a token obtained elsewhere — until FIX-37 it also sat in `notification_logs` in clear — and an unthrottled indexed lookup against a scale-to-zero database, which is the IMP-37 outage shape on a different path and the stronger reason. Successes are counted as well as failures: `skipSuccessfulRequests` would be kinder to a shared NAT but would exempt exactly the traffic that keeps the compute awake, and a test pins that choice. IMP-01 still applies — in-process, per-instance. +6 tests; api 631 → 637, 4/4 tasks, 1,333 total. Noted on the way: `RATE_LIMIT_BOOKING_CREATE` in `packages/config` is imported by nothing and duplicates a hardcoded value | security | api | `cfea8a8` |
| 2026-11-28 | **`notification_logs` stops storing message content** — the table held `payload: { message, vars }`, making it a plaintext credential store: `vars.code` is the OTP that `otp.service.ts:31` bcrypt-hashes into `OtpCode.codeHash` eight lines earlier, `BOOKING_CONFIRMED` ends `Код: {{bookingToken}}`, and `BOOKING_REMINDER` carries the same `@unique` token inside `{{cancelUrl}}`. `recipient` is indexed, so all three were queryable by phone — and OTP authenticates the public booking flow, so this was booking takeover, not a leak. **Not latent:** the row is written on every *attempt*, and an unconfigured transport returns without throwing (FIX-27), so it was written regardless of IMP-32. Nothing ever read the column — the only reference to the model in the repo is that one `create`. Now writes channel/recipient/template/status/error only; `payload` made **nullable rather than dropped**, so the purge stays a decision and the migration stays reversible. +6 tests asserting against the whole serialised `create` argument rather than the absence of a key; api 625 → 631, 4/4 tasks, 1,327 total. **FIX-37 stays `open`** for the template-scoped purge of existing rows, which needs a reachable database and must cover all three templates. Corrected two stale `Data-Model` cells on the way (R7): `NotificationPreference` *is* read by `skipReason()`, and `ReminderQueue` has had a worker since 2026-10-20 | security | api | `97d53b3` |
| 2026-11-27 | **`customerPhone` normalised on the staff-side write paths, and the internal PATCH validated** — written in one session, committed and pushed by a concurrent one, reverted off both refs on the owner's instruction, then re-pushed to `dev` on a later one. **Settled 2026-11-27: the commit stays on `origin/dev`; `main` remains `ca1acee` and carries none of it.** `customerPhoneStoredSchema` in `booking-validation.ts` transforms with `normalizePhone()` and then re-checks the **result** with `isValidMKPhone` (the refine is load-bearing: `normalizePhone()`'s last branch prepends `+389` to whatever digits it gets, so a foreign number would otherwise become a confidently wrong E.164 string). Wired into `POST`/`PATCH /client/appointments` and `PATCH /internal/appointments/:id`, the last of which previously validated nothing at all behind a type assertion — it now has a zod schema mirroring its client twin. Deliberately wider than `customerPhoneSchema`, which stays mobile-only because an OTP must arrive. +33 tests (`customer-phone-normalisation.integration.test.ts`); `@bookit/api` 592 → 625. FIX-33 and IMP-35 **both `done`** — `merge-base --is-ancestor f951b46 origin/dev` passes, which is the IMP-27 test. FIX-34 and FIX-35 raised on the way (`normalizePhone()` mangles a `00` prefix; Actions is billing-blocked) | fix | api | [[2026-11-27-customer-phone-normalisation]] |
| 2026-11-27 | **The two-environment pipeline recorded as a pause, not a verdict** — the owner's position: staging + production with a manual gate was a real engineering process and should return once Calendra has clients. Captured as **FEAT-33** with the trigger (first paying client, or a second developer), the five restore steps, where the original design survives verbatim (`git show 37e4eeb^:.github/workflows/ci.yml`, [[ADR-0006-Dev-Prod-Environments]], the runbook's dev half), and three things to do differently — external scheduler before a second compute, a paid Neon plan, uptime checks on both. [[ADR-0010-Single-Production-Environment]], [[ADR-0006-Dev-Prod-Environments]], [[Deployment-Pipeline]] and [[CLAUDE]] now all say "for now" rather than implying permanence. No code changed | docs | vault | `—` |
| 2026-11-27 | [[2026-11-27-health-reports-database-reachability]] — **`/health` reports the database, and a new `/health/ready` can fail.** The ten-day outage was invisible because `/health` returned 200 without ever querying — and making it query would have been the wrong fix, since Railway hits that path every few seconds and a query there holds a scale-to-zero Neon compute awake, which is what caused the outage. So the two questions are split: `/health` stays query-free and 200-while-up but now carries a `database` block built from observations the process already made (the boot `$connect()`, plus failures passing through the global error handler, classified narrowly so P2002/P2025 do not count); `/health/ready` runs one cached `SELECT 1` and answers **503** when the database is unreachable. 46 new tests, including an HTTP test that fails a real route and then asserts `/health` reports it **without** a probe. Not verified against a live database — production is still 402. IMP-39 (code half) | feature | api | `—` |
| 2026-11-27 | [[2026-11-27-single-production-environment]] — **the dev tier removed; one environment, production.** `ci.yml` 280 → 194 lines, both dev deploy jobs gone, `RAILWAY_TOKEN_DEV` / `RAILWAY_DEV_ENVIRONMENT` / `VERCEL_DEV_ALIAS` deleted, the Neon `dev` branch deleted, local `.env` files moved off the **production** database (closes FIX-20). Decision: [[ADR-0010-Single-Production-Environment]]. **Found on the way: the production database has answered HTTP 402 since 2026-11-17 08:33 UTC** — the Neon free allowance was exhausted by the **dev** branch's five-minute reminder poll re-waking its compute inside Neon's five-minute suspend window — ~90% of the bill (~102 of 110.2 CU-hours), and both branches shared the **project's** 100 CU-hours — the allowance is per project, not per account — so suspending it took production down with it; production's own image predates that worker and ran only the hourly SLA check, which makes the **next deploy** the moment of risk. And `/health` could not see any of it. Waiting for the 2026-12-01 reset. Both pollers are now configurable with `0` as an off switch. What Vercel flagged was the **Railway integration**, already removed platform-wide. CI triggers paused until 1 December; the vault moved into the repo at `brain/`. Opened IMP-37, IMP-38, FIX-31, FIX-32 | refactor | ci | `—` |
| 2026-11-01 | **Stale branches and worktrees pruned** — all **10** local `claude/*` branches deleted (5 by `-d`, 5 by `-D` after verifying each merged or superseded) and all **three** `.claude/worktrees/` directories removed. Two of FIX-30's three plaintext-credential copies went with them; the main repo's four entries and the Neon rotation remain. `focused-turing-ac405e` turned out not to be a worktree at all — a 5.5-month-old tree copy with no `.git`, **zero** files unique to it, archived before deletion anyway. `git worktree remove` cannot delete these on Windows (`Filename too long` on deep `node_modules` paths); `rm -rf` then `git worktree prune` works. `git fsck` clean apart from the expected dangling objects. IMP-36 (local half), FIX-30 (partial) | chore | repo | — |
| 2026-10-28 | [[2026-10-28-imp-27-never-reached-dev]] — the IMP-27 jsdom-flake fix **had never been on `dev`**. It was written and committed on 2026-10-20 as `46a95fe`, onto a side branch parented at `a397f32` that was never merged, and it blocked the DISC-18 push eight days later with the exact error it was written to stop. Recovered by `git cherry-pick` → `0c64344`; the hook then passed 21/21 web files and all 7 turbo tasks. The changelog note had said "local, not pushed" and been believed by nobody — [[Changelog-Index]] and [[Backlog]] both read `done`. Audited every other branch: of five stranded commits only this one mattered, the rest superseded or moot. Opened IMP-36 | fix | ci | `0c64344` |
| 2026-10-27 | [[2026-10-27-internal-reschedule-conflict-check]] — `PATCH /internal/appointments/:id` re-checks the slot when it moves an appointment, honouring the **booking's** business `allowDoubleBooking` and returning 409 `SLOT_CONFLICT`, check and write in one transaction. A platform admin could silently stack two appointments on one staff member at a business with overbooking off; the flag table had always claimed otherwise. Either half of the window may now be omitted, closing the second divergence from the client twin. The internal edit modal stops closing on a refusal and names the reason. 16 new tests (10 API, 6 web), mutation-checked in both directions. Decision recorded as [[ADR-0009-Internal-Writes-Respect-Business-Policy]]. Opened FEAT-32, IMP-35, DISC-21 (DISC-18) | fix | api | `1bc5c72` |
| 2026-10-26 | **`main` brought level with `dev`** — fast-forward `fd3e950` → `ca1acee`, 9 commits: the Night Shift public and internal-shell work, the seed password removal, the availability and timezone fixes, the reminder worker, self-service password reset, the security sweep, the deposit/snapshot unification, FIX-22 and FEAT-30. **Nothing deployed to production** — a push to `main` fires no deploy job, and the `workflow_dispatch` was deliberately not run. Three things gate it: the `password_reset_tokens` migration (CI runs no `prisma migrate deploy` anywhere — grepped), the production credentials the Railway incident left un-rotated, and the reminder queue, whose drain is destructive on an environment with no SMS provider. Dev CI green on Test and Build. Opened FIX-30 | chore | ci | `ca1acee` |
| 2026-10-26 | [[2026-10-26-reschedule-sms]] — an eighth SMS template, `BOOKING_RESCHEDULED`, in mk/en/sq, sent by **both** reschedule endpoints when the start instant actually moves and the caller asked for it. Before this a customer moved from 14:30 to 09:00 found out by turning up — both paths texted only on cancellation. Gated on the start instant rather than the wider `slotChanged`, so a staff reassignment or a duration tweak stays quiet, and so the edit forms resubmitting the current time do not text anybody. 22 new tests, mutation-checked in both directions. Opened FEAT-31 (no UI sends the flag on a reschedule yet), DISC-20 (`smsMessage` accepted and discarded) and IMP-34 (templates disagree about date format) (FEAT-30) | feature | api | `ca1acee` |
| 2026-10-26 | [[2026-10-26-internal-reschedule-timezone]] — `PATCH /internal/appointments/:id` converts with `mkLocalToUtc()` instead of `new Date(y, mo - 1, d, h, min)`, so an internally rescheduled appointment is stored at the instant the admin typed; the optimistic row on that page stops reading the viewer's timezone. First HTTP tests for the endpoint, proven by reverting the fix — **nine hours** out on a non-UTC host, not the 1–2 the backlog claimed. Opened DISC-18 (no conflict check there), FEAT-30 (nobody tells the customer their appointment moved), FIX-29 (the seed has the same bug) and DISC-19 (`FIX-23` names two items) (FIX-22) | fix | api | `ca1acee` |
| 2026-10-25 | [[2026-10-25-railway-incident-credential-rotation]] — Railway's October 21 env-var breach: **dev** JWT secrets and Neon password rotated and verified, `API_BASE_URL` fixed. Nothing had been removed — both environments still match the runbook, and no Railway principal ever touched a Vercel variable. Audit opened FIX-26 (ephemeral logo uploads), FIX-27/IMP-32 (OTP undeliverable, and logged in plaintext), FIX-28, IMP-33, DISC-17. **Production not yet rotated** | security | infra | — |
| 2026-10-21 | **Vault correction** — the Railway dev environment is `dev`, not `staging`. Nine stale references fixed in [[Deployment-Pipeline]] and [[Environment-Setup-Runbook]] (token scope, env name, `RAILWAY_DEV_ENVIRONMENT` default); [[ADR-0006-Dev-Prod-Environments]] annotated rather than rewritten. Found while diagnosing a failed dev deploy | docs | vault | — |
| 2026-10-20 | [[2026-10-20-night-shift-internal-shell]] — the internal portal **shell** on the tokens: 256/76px sidebar with an off-canvas drawer below 900px, sticky blurred header with breadcrumb and language pill, new ⌘K command palette; `Sidebar`/`Header` restyled in place with the client branch pinned by tests (FEAT-24) | feature | web | `eabb3c7` |
| 2026-10-20 | [[2026-10-20-availability-window-and-timezone]] — staff are filtered by service qualification, the 90-day window and past slots are enforced, the booking query covers the MK day by overlap; and `mkLocalToUtc` turns out to have been **7 hours wrong on any non-UTC host**, not merely host-dependent (IMP-03, IMP-04, IMP-05, FIX-04, FIX-05) | fix | api | `ace8708` |
| 2026-10-20 | [[2026-10-20-reminder-queue-worker]] — the reminder queue is drained for the first time; claim-before-send, skip-the-past, honours the reminder opt-out; new `/cancel/[token]` page so `{{cancelUrl}}` is not a dead link (FEAT-02, half of IMP-06) | feature | api | `b6444cd` |
| 2026-10-20 | [[2026-10-20-self-service-password-reset]] — `forgot-password`/`reset-password` endpoints, hashed single-use tokens, the missing proxy routes and the landing page; `@bookit/ui` typechecks clean (FIX-16, FIX-14) | feature | api | `45a41fb` |
| 2026-10-20 | [[2026-10-20-security-otp-admin-email-booking-switch]] — the `000000` OTP bypass becomes opt-in, `ADMIN_EMAIL` loses its personal fallback, and `isOnlineBookingEnabled` actually refuses bookings with 403 (FIX-01, FIX-02, DISC-11) | security | api | `31b178f` |
| 2026-10-20 | [[2026-10-20-unify-deposit-and-snapshot]] — one deposit calculation with a stated precedence between the two configs; one `serviceSnapshot` writer and reader, fixing 0 MKD earnings on the internal businesses list (DISC-01, DISC-02, DISC-03, DISC-12) | fix | api | `4a00e0f` |
| 2026-10-20 | [[2026-10-20-night-shift-booking-flow]] — public business page and the three booking steps rebuilt in Night Shift; new `book` theme scope, `admin` scope renamed `portal`; `BookingHeader` and two date tables de-duplicated (FEAT-27) | feature | web | `5151738` |
| 2026-10-20 | [[2026-10-20-jsdom-tests-load-flake]] — web and ui jsdom suites run on `threads` with 2 workers and a 20 s test timeout, so the pre-push hook stops flaking with `Failed to start forks worker` (IMP-27). ⚠️ **`46a95fe` never reached `dev`** — it sat on an unmerged side branch for eight days and this row's bare hash is what hid that; actually landed 2026-10-28 as `0c64344` → [[2026-10-28-imp-27-never-reached-dev]] | fix | ci | `46a95fe` → `0c64344` |
| 2026-10-20 | [[2026-10-20-production-domain-and-db-baseline]] — production on `calendra.mk` / `api.calendra.mk`; production DB baselined (P3005); dev on Neon branch; CI checks the baked-in API URL; first CI run: four workflow fixes (RAILWAY_ENV clash, pnpm in Vercel jobs, alias via API) | chore | infrastructure | `a397f32`…`073a6ed` |
| 2026-10-20 | [[2026-10-20-seed-carries-no-passwords]] — all nine committed seed passwords replaced by `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`/`SEED_PASSWORD`; the seed refuses any non-localhost `DATABASE_URL`, since `NODE_ENV` cannot catch the FIX-20 accident; new `create-admin.ts` for provisioning a real admin (FIX-19, new FIX-23) | security | db | `19868f2` |
| 2026-10-16 | [[2026-10-16-dev-prod-environments]] — green `dev` auto-deploys to dev; production only by manual dispatch on `main`; Neon `directUrl`; CORS origin list; Railway healthcheck | chore | ci | `a397f32` |
| 2026-10-13 | [[2026-10-13-night-shift-public-redesign]] — public homepage, header/footer and login modal rebuilt in the Night Shift design; route-scoped light/dark theme and colour tokens | feature | web | `5631cdd` |
| 2026-08-28 | [[2026-08-28-ci-gated-deploys]] — production deploys move inside CI behind `needs: [test, build]`; CI now runs on `dev`; `build` added to `pre-push` | chore | ci | uncommitted |
| 2026-07-27 | [[2026-07-27-development-workflow]] — change lifecycle + Definition of Done; non-blocking docs reminder in `pre-push` | chore | ci | uncommitted |
| 2026-07-27 | [[2026-07-27-feature-entitlements-epic]] — modular-features epic; double-booking config verified as already shipped | docs | vault | — |
| 2026-07-27 | [[2026-07-27-backlog-created]] — backlog page + 61 seeded items | docs | vault | — |
| 2026-07-27 | [[2026-07-27-vault-initialized]] | docs | vault | — |

---

## Reconstructed history

Commits predating the vault, kept as a compact record. Any of these can be promoted to a full
changelog note if it becomes relevant — see "Retroactive entries" in [[Change-Logging-Protocol]].

### July 2026 — infrastructure
| Commit | Change |
|---|---|
| `2d2045c` | fix(docker): copy `tsconfig.base.json` so ts-node resolves it in the container |
| `53a0484` | fix(web): `extensionAlias` so webpack resolves `.js` → `.ts` in workspace packages |
| `65e5f26` | ci: bump actions to v6 (native Node.js 24) |

### June 2026 — booking rules & hardening
| Commit | Change |
|---|---|
| `d4474bd` | feat: 7 UI/UX improvements — calendar picker, dropdown overflow, translations, schedule height, online-reservations toggle |
| `85f9af9` | **feat: enforce slot fit-check + double-booking config** → [[ADR-0001-Slot-Fit-Check]], [[ADR-0002-Slot-Granularity]] |
| `cf88ed7` | feat: 12 product improvements — booking UX, calendar, validation & tests |
| `eff68e1` | test(api): broaden coverage scope + cover SMS/email services |
| `28d5b79` | refactor(api): extract services + add shared helpers → [[System-Architecture]] |
| `111755a` | **feat(api): security & operational hardening** → [[Security-Controls]] |
| `573a803` | feat(slots): show unavailable times as disabled buttons in the picker |
| `e5a0a07` | feat(slots): gap-filling slot engine + edge-case tests → [[Availability-Engine]] |
| `b3c6320` | feat(internal): appointment edit/cancel PATCH + dashboard trends + i18n keys |

### May–June 2026 — notifications & onboarding
| Commit | Change |
|---|---|
| `262d6fd` | feat(notifications): i18n support + instant onboarding triggers → [[Notifications]] |
| `72109af` | fix(onboarding): self-heal stale localStorage/server desync |
| `f87605f` | **fix(regression): do not write `onboardingCompletedAt` from the background job** → [[Onboarding]] |
| `7999020` | **fix(security): filter client dashboard notifications by `targetAudience`** → [[Multi-Tenancy]] |
| `6390157` | feat(notifications): in-app notification system with bell UI and SLA scheduler |
| `e29c6e3` | chore(db): migration for notification system schema |
| `169968c` | feat: onboarding drawer v2 — 5 steps, counters, stricter profile check |
| `54a026a` | feat: onboarding drawer with confetti celebration + Vitest suite |

### May 2026 — auth, ghost mode, 2FA
| Commit | Change |
|---|---|
| `a7aacb7` | fix(ghost): banner on `/profile`, ghost icon, clear `ghost_token` on auth events |
| `db28121` | feat: ghost-mode profile, 2FA polish, persistent onboarding, homepage max cap |
| `18924c4` | feat: ghost mode, 2FA states, onboarding completion, HoverTooltip + tests → [[Impersonation-Ghost-Mode]] |
| `2690f05` | feat: TOTP 2FA, MK terminology fix, admin 2FA exemption → [[Authentication-and-2FA]] |
| `66d5301` | fix(auth): use translated error in LoginModal, not the raw server message |

### Earlier
| Commit | Change |
|---|---|
| `d45f730` | feat: rich text editors, live validation, phone format, blocked-date warnings |
| `815862c` | feat: dynamic browser tab titles (i18n) + recurring booking migration |
| `2c97df3` | feat: 22 UX/bug-fix improvements across client and internal portals |
| `8e116bd` | feat: 9 internal-portal fixes (deposit tracking, chart, i18n, ghost mode, cancel SMS) |
| `9a0f38e` | feat: issues 13–20 — UX polish, SMS cancel modal, three-dot menus, table fixes |
| `a055b24` | fix: 12 UI and UX improvements across booking, appointments, admin |

## Uncommitted work on `dev`

As of 2026-07-27 the working tree carries an in-progress security pass:

**Modified** — `rate-limit.middleware.ts`, `client.routes.ts`, `internal.routes.ts`,
`upload.routes.ts`, `impersonation.service.ts` (+ test)

**New** — `apps/api/src/lib/ssrf.ts` (+ test), `apps/api/src/integration/`

Covered by [[Security-Controls]]. Write a proper changelog note when it lands.

As of 2026-10-13 it also carries the first half of the Night Shift redesign — all of it under
`apps/web/`. → [[2026-10-13-night-shift-public-redesign]]
