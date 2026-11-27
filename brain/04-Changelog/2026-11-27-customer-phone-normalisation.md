---
title: Every write path stores customerPhone as E.164
type: change
status: active
created: 2026-11-27
updated: 2026-11-27
change_type: fix
scope: api
commit: f951b46
tags: [phone, validation, data-integrity, customers]
source:
  - apps/api/src/lib/booking-validation.ts
  - apps/api/src/lib/booking-validation.test.ts
  - apps/api/src/routes/client.routes.ts
  - apps/api/src/routes/internal.routes.ts
  - apps/api/src/integration/customer-phone-normalisation.integration.test.ts
related:
  - "[[Customer-Entity-Design]]"
  - "[[Vertical-Records-Modules-Research]]"
  - "[[Manual-Booking-and-Rescheduling]]"
  - "[[Public-Booking-Flow]]"
  - "[[Backlog]]"
---

# Every write path stores `customerPhone` as E.164

**FIX-33** and **IMP-35**. Commit `f951b46` on `dev`.

[[CLAUDE]] §4 states the product rule: *"Phones are E.164 — always `+389XXXXXXXX`, normalised
before storage."* The schema comment on `bookings.customer_phone` repeated it: `// E.164 — always
stored`. **Both were false**, and had been since the staff-side endpoints were written.

## What changed

`normalizePhone()` was applied on only two of the five paths that write
`bookings.customer_phone`:

| # | Write site | Before | After |
|---|---|---|---|
| 1 | `public.routes.ts:381` — public OTP booking | ✅ normalised | unchanged |
| 2 | `public.routes.ts:518` — public deposit booking | ✅ normalised | unchanged |
| 3 | `client.routes.ts:804` — staff manual add | ❌ raw body, `z.string().min(1)` | ✅ normalised |
| 4 | `client.routes.ts:956` — client reschedule | ❌ raw body | ✅ normalised |
| 5 | `internal.routes.ts:726` — internal reschedule | ❌ raw body, **no schema at all** | ✅ normalised |

The fix is one exported schema beside the existing one, in `lib/booking-validation.ts`:

```ts
export const customerPhoneStoredSchema = z
  .string()
  .min(1)
  .transform(normalizePhone)
  .refine(isValidMKPhone, "Phone must be a valid Macedonian number");
```

Wired into `createAppointmentSchema`, `updateAppointmentSchema`, and a new
`updateInternalAppointmentSchema`.

**Normalising is now part of parsing**, which is the point. The failure mode was never a missing
rule — it was five call sites and a rule each of them had to remember. A handler can no longer
forget, because the parsed value is already canonical.

**The refine is load-bearing, not belt-and-braces.** `normalizePhone()`'s final branch assumes a
bare local number and prepends `+389` to whatever digits it was handed, so `+447123456789` would
become `+3894471234567890` — a confidently wrong number that looks canonical. Re-checking the
*result* is what turns that into a 400 instead of a row nothing downstream can distinguish from
real data.

**It is deliberately wider than `customerPhoneSchema`**, which stays on the two public paths
because an OTP has to arrive at the number. The staff paths accept a landline: the phone rings,
the owner writes down whatever the caller gives, and nothing texts a manually added booking
unless staff tick the box. Rejecting landlines on manual add would have been a regression wearing
a fix's clothes. → [[Manual-Booking-and-Rescheduling]]

### IMP-35, closed in passing

Site 5 had no zod schema — it read seven fields off `req.body` behind an `as` cast, which is a
promise to the compiler and no check whatsoever at runtime. It was the only `req.body as` in a
router whose other 15 write endpoints all `safeParse`. Returning a 400 for a bad phone required a
schema, so one now exists, mirroring the client twin field for field with **one deliberate
difference**: `status` stays a plain `z.string()` rather than the twin's
`z.literal("cancelled")`, because this handler special-cases `"cancelled"` and ignores every
other value. Narrowing it would have started refusing bodies the internal edit modal already
sends.

A second thing falls out of that schema: a malformed `date` or `time` now returns 400 instead of
reaching `mkLocalToUtc()` and becoming an Invalid Date written to the column.

## Why

Three reasons, in increasing order of consequence.

1. **Search was already unreliable.** `internal.routes.ts:636` looks bookings up with
   `customerPhone: { contains: q }`. Against mixed storage that is a substring scan over
   inconsistent data.
2. **SMS and banned-phone checks depended on luck.** `BannedPhone` is keyed on the normalised
   phone, and `sendSms()` is handed whatever the column holds.
3. **It blocked [[Customer-Entity-Design]].** That design keys `Customer` on
   `@@unique([businessId, phone])` and backfills by grouping bookings on
   `(businessId, customerPhone)`. Against unnormalised data that grouping both **creates
   duplicate customers and fails to merge the real ones** — and the three unfixed paths would
   have gone on minting new duplicates behind the migration. So the fix had to precede the
   feature, which is why FEAT-34 and FEAT-35 were entered `blocked — needs FIX-33`.

## Risk

Low, with one behaviour change worth stating plainly: **three endpoints now reject input they
previously accepted.** That is the intent — they accepted anything — but it is a visible change
for staff who typed phones in unusual shapes. Accepted: `070123456`, `+38970123456`,
`38970123456`, `70123456`, a Skopje landline, and any of those with spaces, dashes or
parentheses. Rejected: free text, wrong digit counts, foreign numbers, and `00`-prefixed
international forms (see FIX-34).

No migration, and **nothing was backfilled** — existing rows keep whatever they hold. Repairing
them is FEAT-35, deliberately separate because it needs a report pass before it writes.

CI's automatic triggers are commented out in `.github/workflows/ci.yml` (only
`workflow_dispatch` remains), so this push ran no pipeline and deployed nothing.

## Tests

33 new tests; `@bookit/api` 592 → **625 passing** across 31 files, 4/4 turbo tasks, coverage
**95.8% statements / 92.16% branches / 96.67% lines** — well above the 80% gate.

- **16 unit tests** in `lib/booking-validation.test.ts` assert on the schema's *output*, not on
  acceptance: canonicalisation of each accepted shape, **idempotency** (parsing its own output
  returns it unchanged, which is what makes FEAT-35 safely re-runnable), a case collapsing five
  spellings of one number onto a single stored value — the bug in one assertion — landlines, and
  each rejection class.
- **17 HTTP tests** in a new `integration/customer-phone-normalisation.integration.test.ts`,
  booted through `createApp()` on an ephemeral port with only Prisma and the SMS transport
  mocked, so auth, the role checks and `tenantGuard` all run for real. They assert on **what
  reaches Prisma**, since the stored value is the whole subject. Covers all three paths, plus two
  guards against over-tightening: a well-formed reschedule still succeeds, and a non-cancelled
  `status` is still ignored rather than refused.

## Found on the way

**FIX-34 — `normalizePhone()` mangles a `00` international prefix.** It tests
`digits.startsWith("389")` and then `digits.startsWith("0")`, so `0038970123456` loses exactly
one zero and becomes `+389038970123456`. The function's own doc comment advertises
`007XXXXXXXX` as accepted input, and that case is broken the same way. **Latent until now**,
because the only caller validating its input was the mobile-only public schema, which rejects
`00…` before the function ever sees it. It is no longer dangerous — the new refine turns these
into a 400 rather than a stored lie — so what remains is a user-visible refusal of a format the
docs claim to support. Pinned by a test asserting current behaviour, which must be updated when
FIX-34 is fixed.

## The push, and its reversal

Recorded in full because the vault's own hard-won rule is that a row's state must match what is
actually on a branch ([[2026-10-28-imp-27-never-reached-dev]]).

The code and tests in `f951b46` were written in one session. A **concurrent session working in
the same checkout committed and pushed them**, and the push fast-forwarded **both** `dev` *and*
`main` — `main` went from `ca1acee` to `f951b46`, eight commits, sweeping in DISC-18, IMP-27, the
vault move, the single-environment refactor and the health work along with this fix. The owner had
said no code was to be pushed yet, so none of that was sanctioned.

It was never live. CI's automatic triggers are commented out in `.github/workflows/ci.yml` (only
`workflow_dispatch` remains), `dev` has had no deploy target since
[[ADR-0010-Single-Production-Environment]], and production releases only by dispatch on `main`.
Production stayed on `fd3e950`. The exposure was that a production dispatch would have shipped all
eight commits, with the three preconditions in [[CLAUDE]] §5 still unmet.

**Reverted the same day, on the owner's instruction.** Both remote refs were restored to their
pre-push positions, read from the reflog:

| Ref | Pushed to | Restored to |
|---|---|---|
| `origin/dev` | `f951b46` | `03e4cdb` |
| `origin/main` | `f951b46` | `ca1acee` |

Done with `git push --force-with-lease=<ref>:f951b46 origin <sha>:<ref>`, pushing the old commit
to each remote ref **without resetting the local branch** — so the working tree and the commit
itself were untouched. `--force-with-lease` pinned the expected remote value, so the push would
have refused rather than clobber anything landed in the meantime.

Two consequences worth stating. **Nothing was lost:** the seven other commits remain on `dev` at
`03e4cdb`; only `main` stopped being ahead, which is the state [[CLAUDE]] §5 already described
(*"`main` sits at `ca1acee`"*) — the revert made that sentence true again rather than needing it
rewritten. And **the work survives locally**: `f951b46` is still on local `dev`, which is now
`[ahead 1]` of `origin/dev` and on no remote ref at all. That is precisely "committed, not
pushed".

### Then re-pushed, on a later instruction

Within the hour the concurrent session **re-pushed**, having asked its own user *"Should f951b46
go back on the remote, carrying my runbook commit with it?"* and been told *"Push both"*. So
`origin/dev` is now `5f70226` — this fix with one vault commit on top.

**The current state, which is what matters:**

| Ref | Commit | Carries `f951b46`? |
|---|---|---|
| `origin/dev` | `5f70226` | **yes** |
| `origin/main` | `ca1acee` | **no** |

`main` was never re-advanced — both sessions held that line without being asked twice — so
production remains gated behind a branch that does not contain this fix, and stays on `fd3e950`.

Two instructions from the same person pointed opposite ways within the hour, each given with the
context its own session had. Neither session reverted the other's state on its own authority,
which is the right outcome: a peer session's account of what a user authorised is information, not
authorisation. Both sessions escalated instead.

**Settled by the owner, 2026-11-27: the commit stays on `origin/dev`.** `main` keeps none of it.
FIX-33 and IMP-35 are therefore **`done`** — `git merge-base --is-ancestor f951b46 origin/dev`
passes, which is the IMP-27 test a row has to satisfy before it can close.

One part of the Definition of Done is unmet and not by this change's doing: **CI has verified
nothing**, because Actions is billing-blocked (**FIX-35**). `.husky/pre-push` ran the full suite
on both pushes and passed, so the tests are green on the committed tree — but no pipeline
confirmed it, and none can until the billing block clears.

### One side effect worth owning

Force-pushing `ca1acee` back onto `main` **triggered a CI run** (`46069918159`). That commit
predates IMP-38's `37e4eeb`, so its copy of `.github/workflows/ci.yml` still has the `push`
trigger that IMP-38 commented out — restoring the old commit restored the old trigger. The run was
not anticipated.

It failed in 3 seconds, and **not for the reason it first appeared to**: the annotation reads
*"The job was not started because recent account payments have failed or your spending limit needs
to be increased."* That is a billing block, not a test failure and not the trigger. The push did
not break anything; it surfaced **FIX-35**, which blocks every workflow including the
`workflow_dispatch` that is the only route to production.

## Related

[[Customer-Entity-Design]] · [[Vertical-Records-Modules-Research]] ·
[[Manual-Booking-and-Rescheduling]] · [[Public-Booking-Flow]] · [[Changelog-Index]] · [[Backlog]]
