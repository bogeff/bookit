---
title: The internal reschedule stops double-booking staff
type: change
status: active
created: 2026-10-27
updated: 2026-10-28
change_type: fix
scope: api
commit: 1bc5c72
tags: [booking, rescheduling, internal-portal, concurrency, tenancy]
source:
  - apps/api/src/routes/internal.routes.ts
  - apps/api/src/integration/internal-appointments.integration.test.ts
  - apps/web/src/app/(internal)/internal/appointments/page.tsx
  - apps/web/src/app/(internal)/internal/appointments/page.test.tsx
related:
  - "[[Manual-Booking-and-Rescheduling]]"
  - "[[ADR-0009-Internal-Writes-Respect-Business-Policy]]"
  - "[[2026-10-26-internal-reschedule-timezone]]"
  - "[[Backlog]]"
---

# The internal reschedule stops double-booking staff

**Type:** fix · **Scope:** api · **Commit:** `1bc5c72` · **Date:** 2026-10-27 (committed 2026-10-28)

Closes **DISC-18**. Opens **FEAT-32**, **IMP-35**, **DISC-21**.

## What changed

`PATCH /api/v1/internal/appointments/:id` now re-checks the slot when it moves an appointment,
exactly as its client twin has always done:

- **The overlap check runs** when the start instant changes — `slotConflictWhere()` against that
  staff member's active bookings, with the booking itself excluded.
- **`Business.allowDoubleBooking` decides**, read from the *booking's* business rather than the
  JWT, because internal roles carry no `businessId`. `true` short-circuits the query entirely.
- **Check and write are one `prisma.$transaction`.** The endpoint had no transaction at all.
- **A refused move returns `409 SLOT_CONFLICT`** with the same body the client path returns, and
  nothing is written — including no reschedule SMS, since the send sits after the transaction.
- **Either half of the window may now be omitted.** `date` or `time` alone falls back to the
  stored value for the other, rendered back into Skopje wall clock. This was the second half of
  DISC-18: the handler required *both*, so a time-only move was accepted with a `200` and then
  silently ignored.

On the web side, the internal edit modal **used to close on every response**, success or not. A
refusal therefore looked like a save that had simply declined to move anything. It now stays open
and names the reason — `t.slotAlreadyBooked` for a conflict, `t.appointmentSaveFailed` otherwise,
both of which already existed in all three locales.

## Why

An internal admin could silently stack two appointments on one staff member at a business that had
deliberately switched overbooking **off**. Nothing refused it, nothing logged it as unusual, and
the business found out when two customers arrived for the same chair.

The rule itself was never in doubt — [[Manual-Booking-and-Rescheduling]]'s `allowDoubleBooking`
table already claimed ❌ for a reschedule under the default flag. It just did not hold on this
endpoint, because the handler was written without the check and the table was written from the
client path. The discrepancy was found on 2026-10-26 while fixing the timezone bug next door
(→ [[2026-10-26-internal-reschedule-timezone]]).

What needed deciding was not *whether* overlapping is bad but **whose policy governs a write the
platform operator makes on a business's behalf**. The business's, recorded as
[[ADR-0009-Internal-Writes-Respect-Business-Policy]]: internal roles are broader in reach, not in
licence to ignore what a tenant has configured. An override, if ever wanted, is an explicit audited
`force` — FEAT-32, not today's behaviour.

## Risk

**A support agent can now be refused.** That is the intended trade-off, but it is a new failure
mode on a path that previously always succeeded, and the only way through is for the business to
change its own setting. Watch for it: if internal staff hit the 409 regularly, FEAT-32 is the
answer, not relaxing this.

**The second change is a behaviour change, not only a fix.** `date` alone or `time` alone used to
be ignored; it now moves the appointment. No caller sends a half window — the edit modal's Save
button is disabled unless both fields are filled — so nothing in the product changes shape today.
A future caller sending a partial window will get the client path's semantics, which is the point.

## Tests

`apps/api/src/integration/internal-appointments.integration.test.ts` — 10 new HTTP tests over the
booted app (24 in the file, up from 14):

| Pinned | Why it matters |
|---|---|
| 409 + nothing written on an occupied slot | the bug itself |
| The `where` the conflict query is built with | staff, active statuses, the half-open window, `id: { not: … }` — asserted as one object, so a wrong field is a failure |
| `allowDoubleBooking: true` → no query, write proceeds | the opt-in still works |
| The flag is read from `biz-1`, the booking's business | an internal caller has no `businessId` to read it from |
| A pure field edit is never checked | an already-overlapping booking stays editable |
| Re-submitting the stored window is not a move | the edit form does this on every save; it must never 409 |
| One `$transaction` | check and write are atomic |
| No SMS on a refused move | the send sits after the transaction |
| Cancellation skips the check | a cancelled slot occupies nothing |
| `date` alone / `time` alone keep the other half | the second divergence |

`apps/web/src/app/(internal)/internal/appointments/page.test.tsx` — new file, 6 tests: conflict,
other refusal, dead connection, success, a stale message cleared by a corrected save, and the
Skopje date/time actually sent.

**Mutation-checked in both directions.** Swallowing the `SLOT_CONFLICT` throw fails 2; ignoring
`allowDoubleBooking` fails 1; restoring `date && time` fails 2; making the web modal ignore a
refusal fails 3. The suite is green at 1,232 tests across the four packages, and both
`@bookit/api` and `apps/web` typecheck with no new errors.

> One mutation silently did not apply on the first pass — the replacement string used `\n` against
> a CRLF file — and the run came back green, which read as "the flag is unverified", not "the flag
> is fine". Worth remembering: a mutation check is only evidence if the mutation is confirmed to
> have landed.

## Found on the way

- **FEAT-32** — no explicit override exists. If internal staff genuinely need to overlap, it
  should be a `force` flag with its own audit action, not role-based exemption. The shape is
  described in ADR-0009's rejected alternative 2.
- **IMP-35** — this handler still validates nothing. It reads `req.body` through a raw
  `as { … }` cast where every other write endpoint in the file parses a zod schema, so a
  malformed `date` reaches `mkLocalToUtc()` instead of bouncing as a 400.
- **DISC-21** — the internal endpoint accepts neither `staffId` nor `serviceId` nor
  `durationMinutes`, all of which its client twin takes. An internal admin can move an
  appointment in time but cannot reassign it, and the internal modal offers no staff picker.
  Either the capability is missing or the endpoint is deliberately narrower; the API surface note
  does not say which.

## Related

[[Manual-Booking-and-Rescheduling]] · [[ADR-0009-Internal-Writes-Respect-Business-Policy]] ·
[[2026-10-26-internal-reschedule-timezone]] · [[2026-10-26-reschedule-sms]] · [[Backlog]]
