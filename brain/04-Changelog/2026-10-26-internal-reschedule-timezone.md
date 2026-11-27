---
title: The internal reschedule reads Skopje time, not the server's
type: change
status: active
created: 2026-10-26
updated: 2026-10-26
change_type: fix
scope: api
commit: ca1acee
tags: [timezone, booking, internal-portal, rescheduling]
source:
  - apps/api/src/routes/internal.routes.ts
  - apps/api/src/integration/internal-appointments.integration.test.ts
  - apps/web/src/app/(internal)/internal/appointments/page.tsx
related:
  - "[[Timezone-and-Localization]]"
  - "[[Manual-Booking-and-Rescheduling]]"
  - "[[2026-10-20-availability-window-and-timezone]]"
  - "[[Backlog]]"
---

# The internal reschedule reads Skopje time, not the server's

**Type:** fix · **Scope:** api (+ web) · **Commit:** `ca1acee` · **Date:** 2026-10-26

Closes **FIX-22**. Opens **DISC-18**, **FEAT-30**, **FIX-29**, **DISC-19**.

## What changed

`PATCH /api/v1/internal/appointments/:id` now converts the submitted date and time with
`mkLocalToUtc()`. It used to build the new start with `new Date(y, mo - 1, d, h, min)`, which
parses in the **host's** timezone, so the Skopje wall clock an admin typed was stored as whatever
instant that clock named *on the server*.

The internal appointments page builds its optimistic row with the same helper, instead of
re-deriving the instant from the viewer's browser timezone.

## Why

FIX-22, catalogued 2026-10-20 while clearing `tsc` errors in that handler. `mkLocalToUtc()` exists
for exactly this and the client-side reschedule path has always used it — this endpoint was the
one that never did. Rule 1 of [[Timezone-and-Localization]] § *Rules for new date code* already
forbade it; the rule now names this form explicitly, because `new Date(y, mo - 1, d, h, min)`
reads as arithmetic rather than parsing and is the version that survives review.

### The backlog understated it

FIX-22 said "a container running UTC shifts every internally-rescheduled appointment by 1–2
hours". That is the production case only. The error is the **host's whole offset**, so on a
developer machine it is far larger. Measured by reverting the fix and running the new test on the
owner's `America/Los_Angeles` machine:

```
PATCH { date: "2026-01-15", time: "14:30" }
  stored    2026-01-15T22:30:00.000Z
  correct   2026-01-15T13:30:00.000Z     ← nine hours out
```

This is the same shape as FIX-05 and for the same underlying reason — a zoneless local
construction — but with no compensating correction to half-hide it.
→ [[2026-10-20-availability-window-and-timezone]]

## Files touched

- `apps/api/src/routes/internal.routes.ts` — `mkLocalToUtc(date, time)` replaces the local-zone
  construction in the reschedule branch; `mkLocalToUtc` added to the `@bookit/utils` import.
- `apps/api/src/integration/internal-appointments.integration.test.ts` — **new.** Eight HTTP
  integration tests for the endpoint.
- `apps/web/src/app/(internal)/internal/appointments/page.tsx` — the optimistic row after a
  successful save uses `mkLocalToUtc()`; `@bookit/utils` was already a workspace dependency.

## Impact

**Internal admins and the customers they move.** Every appointment rescheduled from the internal
portal since that endpoint shipped is stored at the wrong instant — one hour off in Skopje winter,
two in summer, on the UTC containers production runs. The booking is wrong in the database, so the
customer's reminder, the staff calendar and the business's day all agree on the wrong time.

**No migration, and no back-fill is attempted.** Nothing distinguishes an appointment that was
rescheduled internally from one that was not: the handler overwrites `startTime` in place and the
audit row records only `{ bookingId }`, not the old and new values. Shifting historical rows by a
guessed offset would corrupt the correct ones. Production holds seed data today
(→ [[2026-10-20-production-domain-and-db-baseline]]), so there is nothing real to repair; if this
endpoint is used before launch, the rows it touched are wrong and must be corrected by hand.

The web change is cosmetic — it only affected the row shown between saving and the next fetch, and
only for an admin whose browser was not in Skopje.

## Four findings, left for later

The first two are divergences this endpoint has from its client-side twin; the last two turned up
on the way. All four are out of scope here and now in [[Backlog]]:

- **DISC-18** — the internal path runs **no conflict check**. The client path computes
  `slotChanged` and re-queries `slotConflictWhere()` in a transaction unless the business set
  `allowDoubleBooking`; the internal path writes straight through, so an internal admin can stack
  two appointments on one staff member at a business that has overbooking switched off. The flag
  table in [[Manual-Booking-and-Rescheduling]] does not hold for this endpoint.
- **FEAT-30** — **nobody tells the customer their appointment moved.** There is no
  `BOOKING_RESCHEDULED` template in `packages/config/src/sms.ts`, and neither reschedule path
  sends anything; both notify only on their cancellation branch. The 24-hour reminder carries the
  new time, which is the only reason the move is not entirely silent — and it is useless for a
  move made inside that window.
- **FIX-29** — the **seed** has the same bug this note fixes. `seed.ts`'s `dt()` helper builds
  all 22 seeded bookings with `new Date(y, m - 1, d, h, min)`, so a fixture that reads as a
  10:00 Skopje appointment lands at a different instant on every developer machine. P3: it
  makes seeded databases incomparable rather than breaking anything.
- **DISC-19** — not a code finding. `FIX-23` in [[Backlog]] names **two** items, against that
  page's own "never reused" rule, and both numbers are cited from 2026-10-20 changelog notes,
  so neither can be renumbered without leaving a citation wrong. Left for a decision rather
  than fixed here. Noticed while checking the table columns of the rows this change added.

## Docs updated

- [[Timezone-and-Localization]] — rule 1 names the `new Date(y, mo, d, h, min)` form; *Where it
  matters* covers both reschedule endpoints and the optimistic row; new struck edge case with the
  measurement.
- [[Manual-Booking-and-Rescheduling]] — the "parallel endpoint" edge case now records what is
  fixed and the two divergences that remain; new edge case for the missing reschedule
  notification; `internal.routes.ts` added to `source:`.
- [[Backlog]] — FIX-22 struck with the corrected magnitude; DISC-18, FEAT-30, FIX-29 and
  DISC-19 added.
- [[CLAUDE]] — new shipped bullet; the `Next` ordering flagged as predating the Railway audit;
  the known-gaps count corrected from a stale 67 to a counted 81.

No ADR: this encodes no new decision, it applies an existing rule.

## Verification

- **The test fails against the old code.** The fix was reverted with `git checkout` and the suite
  re-run: 4 of 8 tests failed with the nine-hour error quoted above. Restored, all 8 pass. This is
  the check that matters — an absolute-instant assertion is worthless if it never saw the bug.
- **Both DST halves are asserted**, as exact UTC instants rather than offsets, so the assertions
  are correct on any host: 14:30 on 15 January → `13:30Z` (CET), the same clock on 15 July →
  `12:30Z` (CEST), and 03:30 on the spring-forward day 2026-03-29 → `01:30Z`, already CEST.
- **The surrounding behaviour is pinned too**, so the next edit to this handler cannot quietly
  regress it: the appointment's own duration survives the move, a name-only edit leaves the window
  untouched, a `date` with no `time` is ignored rather than guessed, an unknown id 404s without
  writing, and a `clientAdmin` token gets 403 before any database call.
- `pnpm turbo run test` — 4 packages, all green (405 web, and the API suite including the new
  file).
- `tsc --noEmit` on `@bookit/api` adds **no** new errors; the two that remain are FIX-21's
  `customSlots: null` pair, untouched. `@bookit/web` typechecks clean.
- Not exercised in a browser: reaching the internal appointments page needs an internal login
  against a database that is safe to click around in, which is FIX-20.

## How it shipped

Committed as part of `ca1acee` rather than on its own. This work was still uncommitted in the
shared checkout when FEAT-30 landed on top of it — same two files, overlapping hunks in the
`date && time` branch — so splitting them after the fact would have meant hunk surgery across a
test file neither change owns alone. The two changelog notes carry the detail the single commit
message cannot. → [[2026-10-26-reschedule-sms]]

## Related

[[Timezone-and-Localization]] · [[Manual-Booking-and-Rescheduling]] · [[2026-10-20-availability-window-and-timezone]] · [[Backlog]]
