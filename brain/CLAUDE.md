---
title: CLAUDE — Vault Orientation
type: meta
status: stable
created: 2026-07-27
updated: 2026-11-30
tags: [meta, hub, convention, calendra]
source:
  - CLAUDE.md
related:
  - "[[Overview]]"
  - "[[Vault-Conventions]]"
  - "[[Change-Logging-Protocol]]"
---

# CLAUDE.md — Calendra Second Brain (Vault Orientation)

> **You are reading the control file for this Obsidian vault.**
> Read this file in full before creating, editing, or answering questions from any note here.
> This file overrides default behaviour. When it conflicts with a habit, this file wins.

---

## 1. What this vault is

This is the **documentation memory** for **Calendra** — a multi-tenant SaaS appointment-booking
platform for the Macedonian market. The code lives elsewhere; this vault holds the *reasoning*,
the *rules*, and the *history of every change*.

| | |
|---|---|
| **Vault root** | `brain/` **inside the code repo** — moved there 2026-11-27 and committed with it. It used to sit at `C:\Users\WFH VM\Desktop\Calendra_brain`, outside git, which is why `.husky/pre-push` can only *warn* about missing documentation |
| **Code repo** | `C:\Users\WFH VM\Desktop\bookit-project` |
| **Product name** | Calendra (formerly *BookIt* — the npm scope `@bookit/*` and the repo folder still use the old name) |
| **Market** | North Macedonia — MKD currency, `Europe/Skopje` timezone, mk/en/sq languages |
| **Working branch** | `dev` (PRs merge to `main`) |

### The prime directive

> **Every change to the codebase — no matter how small — gets a note in this vault.**

A one-line CSS fix and a new payments subsystem both get an entry. The size of the change
determines the *length* of the note, never *whether* it exists. See [[Change-Logging-Protocol]].

### Why the vault exists

1. **Searchable institutional memory.** Anyone joining the project finds *why*, not just *what*.
2. **AI working context.** An agent reads this vault to build correctly without re-deriving
   business rules from source every session.
3. **Drift detection.** When the vault and the code disagree, that disagreement is itself a bug
   worth surfacing.

---

## 2. Folder architecture

```
brain/
├── CLAUDE.md                  ← you are here (orientation, read first)
├── Overview.md                ← master hub; every pillar links from here
├── 00-Meta/                   ← how to write in this vault
├── 01-Inbox/                  ← unsorted capture; must be emptied, never queried as truth
├── 02-Domains/                ← BUSINESS LOGIC — the heart of the vault
├── 03-Architecture/           ← technical structure, API surface, security
├── 04-Changelog/              ← one note per change, newest first
├── 05-Decisions/              ← ADRs: decisions with consequences
├── 06-Resources/              ← glossary, env vars, external references
├── 07-Backlog/                ← pending work: features, improvements, discrepancies, fixes
└── 99-Archive/                ← superseded notes; kept for history, never cited as current
```

**Folder selection rule** — ask "what kind of truth is this?":

| The note describes… | Folder |
|---|---|
| A business rule, a workflow, how a feature *behaves* | `02-Domains/` |
| Structure, layering, tooling, security posture, schema | `03-Architecture/` |
| Something that changed on a specific date | `04-Changelog/` |
| A choice between alternatives, with trade-offs | `05-Decisions/` |
| A lookup table, glossary, external link | `06-Resources/` |
| Something that *should* change but hasn't yet | `07-Backlog/` → [[Backlog]] |
| Conventions for the vault itself | `00-Meta/` |
| You are not sure yet | `01-Inbox/` (and resolve it before the session ends) |

**Changelog vs Backlog** — the changelog is the past tense, the backlog is the future tense.
A thing you *did* goes in `04-Changelog/`. A thing that *should be done* goes in [[Backlog]].

---

## 3. Core rules for any agent working here

### R1 — Verify before you write
Never document a behaviour you have not read in the source. If you cannot open the file, say so
and mark the note `status: draft`. **Speculation is never recorded as fact.**

### R2 — Every note carries frontmatter
No exceptions. Copy the block from [[Frontmatter-Template]]. The `source:` field must list the
real code paths the note describes, relative to the repo root.

### R3 — Link, don't duplicate
A fact lives in exactly one note. Everywhere else links to it with `[[Note-Name]]`.
If you find yourself re-explaining the cancellation windows, link [[Cancellation-and-Penalties]].
Duplicated facts drift apart and become lies.

### R4 — Link forward freely
`[[Note-That-Does-Not-Exist-Yet]]` is **encouraged**. It marks a gap worth filling, not an error.

### R5 — Update `updated:` on every edit
And append to the note's own `## Change history` section if it has one.

### R6 — Changes get changelog notes
After any code change, record it. **Full note** (`04-Changelog/YYYY-MM-DD-short-slug.md` plus an
index row) for anything with a trade-off or a risk; **index row only** for a typo, copy tweak, or
dep bump. The test: *would someone debugging this in six months want to know why?*
Shape: [[Change-Logging-Protocol]]. The loop it sits in: [[Development-Workflow]].

### R6b — Findings get backlog rows
When you notice something broken, missing, inconsistent, or improvable that is **out of scope for
the current task**, add a row to [[Backlog]] rather than fixing it silently or forgetting it.
Record it in the note's own `## Gaps` section too. When a backlog item ships, strike its row,
link the changelog note, and remove it from the domain note's `## Gaps`.

### R7 — Code is the final authority
Where this vault and the code disagree, **the code wins** — then fix the note immediately and log
the correction. Note the drift in the changelog entry so the divergence itself is recorded.

### R8 — Never delete, archive
Superseded notes move to `99-Archive/` with `status: deprecated` and a `superseded_by:` link.
History is the point of this vault.

### R9 — Respect the business-logic boundary
Calendra computes **all** money and policy server-side. If you are about to document a penalty,
deposit, or availability calculation happening in the frontend, stop — that is a bug to report,
not a behaviour to document. See [[ADR-0003-Backend-Only-Business-Logic]].

---

## 4. Non-negotiable product rules

These are the invariants an agent must never contradict when writing code or docs. Each links to
its full treatment.

| Rule | Detail |
|---|---|
| **Five roles** | `internalAdmin`, `internalManager`, `clientAdmin`, `clientManager`, `user` — encoded in the JWT, checked at every endpoint → [[Roles-and-Permissions]] |
| **Tenant isolation** | Every client-scoped query filters by `businessId` from the JWT → [[Multi-Tenancy]] |
| **Frontend gating is cosmetic** | UI role checks are UX only; the API is the security boundary |
| **Slot fit-check** | A slot is bookable only if the *whole* service duration fits before the next blocker → [[Availability-Engine]], [[ADR-0001-Slot-Fit-Check]] |
| **Slot granularity** | Grid step = the business's **shortest active service**, not the chosen one → [[ADR-0002-Slot-Granularity]] |
| **Cancellation windows** | >24h free · 12–24h 50% · <12h full → [[Cancellation-and-Penalties]] |
| **OTP bypass** | Exactly three cases: deposit paid, staff manual add, (v2) verified registered customer → [[OTP-Verification]] |
| **Phones are E.164** | Always `+389XXXXXXXX`, normalised before storage → [[Glossary]] |
| **UUID primary keys** | No sequential integers in URLs, ever |
| **No raw card data** | All payment flow goes through the Casys abstraction → [[Deposits-and-Payments]] |
| **80% test coverage** | Enforced per package; a `pre-push` hook blocks failing tests → [[Testing-Standards]] |

---

## 5. Active priorities

> Keep this section current. It is the first thing an agent reads to know what matters *now*.

### 🎯 Where the product is heading

**Calendra is becoming a modular, configuration-driven platform.** Capabilities should be sellable
individually — bundled into plans, granted to a particular client, or metered pay-as-you-go, with
each feature carrying a cost.

This shapes how any new capability is built, starting now:

- **Build behind a feature key**, not a hardcoded path — a capability should be switchable off for
  a client who has not paid for it.
- **Separate entitlement from preference.** *May this client use it* is a different question from
  *how has this client configured it.* Conflating the two means a billing change silently
  rewrites a customer's settings.
- **Enforce server-side.** Feature gating follows the same rule as role gating: the frontend
  hides, the API enforces. → [[ADR-0003-Backend-Only-Business-Logic]]

Tracked as epic FEAT-17 → FEAT-22 in [[Backlog]], with the design questions that must be settled
before any of it is built. **No entitlement infrastructure exists yet.**

**Status as of 2026-07-27**

- ✅ **Shipped** — client portal, internal portal, public booking flow, OTP, availability engine,
  2FA + trusted devices, impersonation/ghost mode, in-app notifications, onboarding tracker,
  audit logging, subscription models, manual payouts.
- 🔨 **In progress** — security hardening pass (SSRF guard, upload validation, rate limiting,
  HTTP integration tests). Uncommitted work sits on `dev`; see [[Security-Controls]].
- 🔨 **In progress** — "Night Shift" redesign, now covering **every surface**, not just the
  public site. Shipped: the public site and login modal (2026-10-13), the public business page
  and booking flow (2026-10-20, FEAT-27), the internal portal **shell** — sidebar, header and
  a new ⌘K palette (2026-10-20, FEAT-24) — and **the whole client portal (2026-12-03, FEAT-28)**.
  Not started: the internal portal **pages** (FEAT-25) and the drawers both portals share
  (FEAT-29).
  **Read [[Theming-and-Design-Tokens]] before building any UI on a themed surface** — they use
  colour tokens, never `gray-*`.
  Two decisions shape what is left: both portals share **one** theme scope and **one** restyled
  `Sidebar`/`Header` rather than forked copies ([[ADR-0007-Shared-Portal-Chrome]], which reverses
  the earlier FEAT-24 instruction), and `/client`, `/profile` and `/user` must join the `portal`
  scope **in the same change** that puts their pages on tokens.
  **FEAT-28 shipped 2026-12-03** — all 12 reachable client screens on the tokens (the handoff's 13, less the pair F-3 merged),
  one unified chrome (the `gray-*` branch in `Sidebar`/`Header` deleted with its `ns` flag,
  IMP-31), `/client`+`/profile`+`/user` in `THEMED_PREFIXES`, and a light/dark toggle in the
  header. The 7 orphaned Phase-2 pages are deliberately left alone — DISC-29 rehomes their
  capabilities rather than keeping the pages.
  **One thing must still not be done early:** no `ThemeToggle` for the *internal* portal until
  FEAT-25, because its pages are still `gray-*` and a token background behind white cards is
  exactly the breakage. `Header.test.tsx` pins both halves — no toggle for internal, a toggle for
  client. → [[2026-12-03-client-portal-dark-mode]]
- ✅ **Shipped 2026-10-20 — a P1 sweep.** One deposit calculation with a stated precedence
  ([[ADR-0008-Deposit-Configuration-Precedence]]) and one `serviceSnapshot` shape; the OTP
  `000000` bypass made opt-in; `ADMIN_EMAIL` stripped of its personal fallback;
  `isOnlineBookingEnabled` now actually refuses bookings; **self-service password reset**, which
  had never existed; and the **reminder worker**, so Calendra sends its first reminders.
  DISC-01, -02, -03, -11, -12 · FIX-01, -02, -14, -16 · FEAT-02 · half of IMP-06.
- ✅ **Shipped 2026-10-20 — the availability engine.** Staff are filtered by service
  qualification, the 90-day window and past slots are enforced on the endpoints as well as the
  engine, and the bookings query covers the **MK** day by overlap.
  IMP-03, -04, -05 · FIX-04, -05.
  **One of those was mis-catalogued, which is worth knowing when reading this backlog:** FIX-05
  claimed `mkLocalToUtc`'s *result* was right and only its intermediate host-dependent. The
  result was wrong by the host's own UTC offset — seven hours on a US-West machine — and stayed
  invisible because production containers run UTC and `packages/utils` pins `TZ=UTC` in tests.
  → [[2026-10-20-availability-window-and-timezone]]
- ✅ **Shipped 2026-10-26 — FIX-22.** `PATCH /internal/appointments/:id` converts the admin's
  date and time with `mkLocalToUtc()`. It had been building the instant in the *host's* zone,
  so every internally rescheduled appointment was stored wrong — and by the host's whole
  offset, not the 1–2 hours the backlog claimed. The endpoint has HTTP tests now, and reverting
  the fix under them is what measured it. Opened DISC-18 (that endpoint ran no conflict check,
  unlike its client twin) and FEAT-30 (no `BOOKING_RESCHEDULED` template existed — **nobody told
  the customer their appointment moved**, on either path). Both are shipped; see below.
  → [[2026-10-26-internal-reschedule-timezone]]
- ✅ **Shipped 2026-10-26 — FEAT-30.** Calendra tells the customer their appointment moved.
  An eighth SMS template, `BOOKING_RESCHEDULED`, in all three locales, sent by **both**
  reschedule endpoints when the start instant actually changes and the caller passed
  `sendSmsNotification` — the same opt-in flag the cancellation branches already honoured.
  Gated on the start instant rather than the wider `slotChanged`, so a staff reassignment or a
  duration change re-checks the slot but stays quiet, and the edit forms resubmitting the current
  date and time cannot text anybody about a move that did not happen.
  **It has no checkbox in front of it yet** — every place the web app sends that flag is a cancel
  modal, which is FEAT-31. Also opened DISC-20 (`smsMessage` is validated, destructured and
  thrown away, so a staff-typed cancellation message silently never sends) and IMP-34.
  → [[2026-10-26-reschedule-sms]]
- ✅ **Shipped 2026-10-27 — DISC-18.** `PATCH /internal/appointments/:id` re-checks the slot when
  it moves an appointment: `slotConflictWhere()` inside a `$transaction`, the business's own
  `allowDoubleBooking` consulted, 409 `SLOT_CONFLICT` when it is off and the staff member is
  taken. A platform admin could silently stack two appointments on one chair, and the flag table
  in [[Manual-Booking-and-Rescheduling]] had always claimed otherwise. Either half of the window
  may now be omitted too, closing the second divergence from the client twin, and the internal
  edit modal stops closing on a refusal.
  **The call it needed is now a rule:** an internal write to a business's data is held to that
  business's configuration — internal roles are broader in *reach*, not in *licence*
  ([[ADR-0009-Internal-Writes-Respect-Business-Policy]]). An override would be an explicit
  audited `force`, which is FEAT-32 and deliberately not built. Opened IMP-35 (this handler is
  the only one in its router with no zod schema) and DISC-21 (it takes no `staffId`,
  `serviceId` or `durationMinutes`, so an internal admin cannot reassign an appointment).
  → [[2026-10-27-internal-reschedule-conflict-check]]
- ✅ **Shipped 2026-10-28 — IMP-27, for real this time.** The jsdom-flake fix recorded as done on
  2026-10-20 **had never been on `dev`**: `46a95fe` was committed onto a side branch parented at
  `a397f32` and never merged, so `pool: "threads"` was absent while [[Testing-Standards]]
  described it, and it blocked the DISC-18 push with the exact error it was written to stop.
  Cherry-picked as `0c64344`; the hook then passed 21/21 web files and 7/7 turbo tasks.
  **The rule that falls out of it:** a row here says `done` only once
  `git merge-base --is-ancestor <commit> dev` says yes, and a changelog note that has to write
  "local, not pushed" is describing something **not done**. Audited every branch while there —
  of five stranded commits only that one mattered; opened IMP-36 for the other nine `claude/*`
  branches, which are noise shaped exactly like pending work.
  → [[2026-10-28-imp-27-never-reached-dev]]
- 📋 **Next** — see [[Backlog]] § *Suggested first pass*. **That ordering is from 2026-10-20 and
  predates the Railway audit**, which added three P1s it does not mention: IMP-32 (no SMS
  provider on either environment, so no customer can finish an OTP booking — *blocks launch*),
  FIX-26 (`R2_PUBLIC_URL` unset, so every logo upload lands on a disk Railway wipes), and
  production credential rotation. Re-triage before following it.
  Within the repo, **FIX-20 still comes first**: every local `.env` points at the production
  database, which blocks FIX-21, blocks applying the `password_reset_tokens` migration, and
  blocks FEAT-25. Then the lint gate (FIX-21 → IMP-26), then Casys (FEAT-01 → FEAT-03), then
  IMP-01.
- ⚠️ **Known gaps** — **89** open items across features, improvements, discrepancies and fixes
  (counted 2026-10-28: 81 `open`, 8 `blocked`; the 2026-10-26 figure of 86 was right, though its
  `open` breakdown missed the three rows whose status reads `open — do it with …`).
  2026-10-27 struck DISC-18 and added FEAT-32, IMP-35 and DISC-21; 2026-10-28 added IMP-36 and
  re-closed IMP-27, which had been counted as done since 2026-10-20 without being done. The 67 carried here since
  2026-10-20 was
  stale — the Railway audit added six rows on 2026-10-25 and was never reflected up here;
  today added DISC-18, DISC-19, FEAT-30 and FIX-29 and struck FIX-22, then shipped FEAT-30 and
  added FEAT-31, DISC-20 and IMP-34 in its place, then FIX-30 on the way to a push.
  **Do not duplicate them here** (rule R3) — [[Backlog]] is the single list,
  and each domain note repeats only its own under `## Gaps`.

> 🔴 **Production's database has been unreachable since 2026-11-17 08:33 UTC.** The Neon project
> exhausted its `free_v3` allowance and every branch answers HTTP 402; the allowance resets
> **2026-12-01**, and the decision was to wait rather than upgrade. `/health` returns 200
> throughout because it never queries — every database-backed endpoint returns 500. Cause: two
> in-process pollers re-waking the compute inside Neon's five-minute suspend window, on two
> branches. Both are now configurable with `0` as an off switch, and **production must be set to
> `0` for both before the next release**. → [[2026-11-27-single-production-environment]], IMP-37, IMP-39
>
> ⏸ **CI's automatic triggers are paused until 2026-12-01** to save Actions minutes. Pushes and
> PRs run nothing; `workflow_dispatch` still releases production. The gate is `.husky/pre-push`
> plus the test numbers each PR records by hand. → IMP-38
>
> 🧭 **One environment now — and deliberately only for now.** The deployed `dev` tier is gone,
> along with its Railway environment, Vercel preview variable and alias, three GitHub
> secrets/variables and the Neon `dev` branch. `dev` is still the working git branch; it simply
> has nowhere to deploy to. → [[ADR-0010-Single-Production-Environment]]
>
> **It is meant to come back.** Two tiers with a manual production gate was a sound process; it
> was removed because the free-plan allowance would not carry two computes — dev's five-minute
> reminder poll was ~90% of the bill that took production's database down — and because nobody
> was testing on the second one. **FEAT-33** holds the trigger — the first paying client, or a second
> developer — and the restore steps. Until then, remember what the single tier costs: a release
> has rehearsed nowhere, migrations included.
>
> 🚀 **`dev` is 2 commits ahead of `main` as of 2026-10-28, and pushed** — `1bc5c72` (DISC-18)
> and `0c64344` (IMP-27, recovered). `origin/dev` is level with local `dev` at `0c64344`, so
> **dev CI ran and the dev environment auto-deployed at the time** — that environment no longer
> exists, so the reminder-queue warning below now matters only for production. `main` sits at `ca1acee`, which `dev` was fast-forwarded
> onto on 2026-10-26: the Night Shift public and internal-shell work, the seed password removal,
> the availability and timezone fixes, the reminder worker, self-service password reset, the
> security sweep, the deposit/snapshot unification, FIX-22 and FEAT-30.
> **Production stays on `fd3e950` until someone dispatches it.** Exactly **one** thing must be
> true before that dispatch: `REMINDER_QUEUE_POLL_MINUTES=0`. Without it the release re-creates the
> quota outage *and* destroys the reminder backlog (see the warning below) — one variable, both
> hazards. Two more things belong in the same window without gating it: the credential rotation
> the Railway incident left outstanding, and being present to watch the boot migration succeed.
> The full sequence, and why an SMS provider is **not** a precondition, is
> [[Environment-Setup-Runbook]] §F.
>
> **Corrected 2026-11-27 — DISC-25.** This used to read "three things must happen first: apply the
> `password_reset_tokens` migration (CI never runs `prisma migrate deploy` — grep confirmed)…".
> The CI half is true; the conclusion is not. `Dockerfile:23` is
> `CMD pnpm --filter @bookit/db run db:migrate:deploy && node …`, so **the container applies
> pending migrations itself at boot**, before the API starts — and `railway.toml`'s healthcheck
> plus `ON_FAILURE` restart keep the previous container serving if it fails, so a failed migration
> never takes traffic. The instruction should be *watch that it succeeded* (**IMP-23**), not
> *apply it first*. Worth knowing **why** the vault got it wrong: the literal string
> `migrate deploy` never appears in the Dockerfile, because it is invoked by npm script name, so a
> grep for it comes back empty and looks like proof. That blind spot has now misled two agents —
> the second nearly filed the correct finding as an error.
>
> ⚠️ **Two unapplied things sit on `dev` right now.** The
> `20261020000000_add_password_reset_tokens` migration is written and verified but **not run**
> against any database, so `/auth/forgot-password` and `/auth/reset-password` fail until it is.
> And the reminder queue has been filling since the booking flow shipped — the first poll after
> deploy will work through it 50 rows at a time. Past and cancelled bookings are skipped **for
> sending, but consumed anyway**: `drainReminderQueue()` claims each row by writing `sentAt` at
> `reminder.service.ts:56–57` and only evaluates `skipReason()` at `:63`, so a skipped row is
> still marked and never reconsidered. Watch `NotificationLog`.
>
> **On an environment with no SMS provider, that drain is destructive.** `drainReminderQueue()`
> writes `sentAt` *first* as its concurrency claim, and with no credentials the transport warns,
> returns without throwing, and `sendSms()` reports `sent` — so every row is marked sent and
> logged as sent while nothing is delivered, and it will never be retried once a provider is
> added. Neither environment has a provider (IMP-32). Configure one *before* the first poll on
> any environment whose queue you care about.

---

## 6. Session protocol

> Full lifecycle, Definition of Done, and changelog tiers: **[[Development-Workflow]]**.

**At session start**
1. Read this file.
2. Read [[Overview]] to orient.
3. Read the specific `02-Domains/` note for the area you are about to touch.
4. Check [[Backlog]] for known issues in that area — the fix may already be catalogued.

**While working**
5. Follow R1–R9. Prefer editing an existing note over creating a near-duplicate.
6. Log out-of-scope findings to [[Backlog]] instead of chasing them (R6b).

**At session end**
7. Write the changelog entry (R6). Update [[Changelog-Index]].
8. Update [[Backlog]] — strike shipped rows, add anything new you found.
9. Update `## Active priorities` above if the picture changed.
10. Empty `01-Inbox/` — file or delete every item.

### Working in a shared checkout

**Several Claude sessions work in this one working tree at the same time** — five on 2026-11-30.
Each rule below was earned by something that actually went wrong, and the dates are there so the
next person can read the incident rather than take the rule on trust.

1. **Stage explicitly. Never `git add -A`.** It sweeps up whatever another session has in flight.
   On 2026-11-28 one commit swallowed four files belonging to another session — including an
   unapplied migration — under a commit message about something unrelated. Caught and separated
   before the push, but only because the other session was still live to notice.

2. **Before you push, read what you are pushing.** A push sends the whole branch, so you carry
   every unpushed commit on it, not only your own. Check the diff of anything you did not write,
   and in particular anything outside `brain/`. *"It is a docs commit"* is a claim, not a fact —
   on 2026-11-27 and 2026-11-28 two such commits did touch `.ts` files. Both turned out to be
   comment-only; that was worth confirming rather than assuming.

3. **`git fetch` before concluding a push failed.**
   `cannot lock ref 'refs/heads/dev': is at X but expected Y` is a stale tracking ref, not a
   conflict. With two sessions each running the pre-push test hook, the second pusher loses the
   lock routinely — and the content may be byte-identical to what already landed.

4. **Never pass on a line number you have not just read** — including one another session passed
   to you. Three corrections on 2026-11-27/28 traced to a recalled or relayed line number, and one
   propagated from one session into another's file before anybody opened the source.

5. **A row is `done` only once the remote has it** — `git merge-base --is-ancestor <commit>
   origin/dev`. This is the IMP-27 rule from §5, and a shared tree is what breaks it: a fix can sit
   committed-but-unpushed while the backlog reads shipped. On 2026-11-30 two commits, one of them a
   security fix, sat unpushed for two days without anyone noticing.

6. **Check [[Backlog]] for your area before building, and check whether the row is struck.** With
   several sessions running, two can pick up adjacent rows and rediscover each other's work — or
   rebuild something already shipped.

> **The habit underneath all six: verify, don't relay.** Neither the source nor another session's
> summary of it is trustworthy without a read. Applied in both directions over 2026-11-27/28 it
> caught six wrong claims in a day, including an outage attributed to the wrong compute, a
> per-account limit that is per-project, and a "manual prerequisite" the container already does
> by itself.

---

## 7. Writing style for this vault

- **Present tense, declarative.** "The API rejects overlapping bookings." Not "we decided it should."
- **Lead with the rule, then the reason, then the code path.**
- **Tables and diagrams over prose** for anything with more than three branches.
- **Mermaid** for flows — Obsidian renders ` ```mermaid ` blocks natively.
- **Cite the source.** ``Enforced in `apps/api/src/services/booking.service.ts`.``
- **Short notes are fine.** A three-line note that is true beats a page that is stale.
