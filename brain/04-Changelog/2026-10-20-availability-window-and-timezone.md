---
title: Availability — staff qualification, booking window, past slots, and a 7-hour timezone bug
type: change
status: active
created: 2026-10-20
updated: 2026-10-20
change_type: fix
scope: api
commit: ace8708
tags: [availability, booking, timezone, utils, known-gap]
source:
  - apps/api/src/services/availability.service.ts
  - apps/api/src/lib/booking-validation.ts
  - packages/utils/src/datetime.ts
related:
  - "[[Availability-Engine]]"
  - "[[Timezone-and-Localization]]"
  - "[[Services-and-Staff]]"
  - "[[Public-Booking-Flow]]"
---

# Availability — staff qualification, booking window, past slots, and a 7-hour timezone bug

**Type:** fix · **Scope:** api · **Commit:** `ace8708` · **Date:** 2026-10-20

Closes **IMP-03**, **IMP-04**, **IMP-05**, **FIX-04**, **FIX-05**.

## What changed

| | |
|---|---|
| **IMP-03** | The staff query filters on `staffServices: { some: { serviceId } }`. Only staff qualified for *this* service are offered. |
| **IMP-04** | `MAX_ADVANCE_BOOKING_DAYS` (90) is enforced — in `getAvailability` and on both public booking endpoints. |
| **IMP-05** | Slots that have already started are no longer bookable. |
| **FIX-04** | The existing-bookings query covers the **MK** day, by overlap rather than containment. |
| **FIX-05** | `mkLocalToUtc()` no longer reads the host timezone. **It was returning wrong answers, not just using a host-dependent intermediate.** |

## Why

### FIX-05 is worse than the backlog said — correcting the record

The backlog row read:

> *It builds `new Date(\`${dateStr}T${timeStr}:00\`)` — parsed in server local time — then
> corrects by the computed offset. **The result is right**, but the intermediate is
> host-dependent. Containers must run UTC.*

**The result was not right.** The correction only cancelled out when the host was already UTC.
On this development machine (`America/Los_Angeles`):

```
mkLocalToUtc("2026-05-19", "00:00")
  returned  2026-05-19T05:00:00.000Z
  correct   2026-05-18T22:00:00.000Z     ← seven hours out
```

It never showed up in production because containers run UTC, and it never showed up in the test
suite because `packages/utils/vitest.config.ts` pins `TZ: "UTC"`. It surfaced here only because
`apps/api/vitest.config.ts` does **not** pin TZ, and a new assertion in this batch compared an
absolute instant.

Anything deriving a UTC instant from a Skopje wall clock was affected on a non-UTC host:
`startOfDayMK()`, the manual-booking and reschedule paths in `client.routes.ts`, and the new
`mkDayRangeUtc()`. `getMKOffsetMinutes()` was always fine — it probes an explicit `Z` instant —
and so `mkLocalTimeToUtc()`, which the availability engine uses for business hours, was fine too.

**The fix** interprets the wall clock as if it were UTC and subtracts Skopje's offset *at that
instant*, read through `formatToParts` on an explicit instant and zone. The host timezone is
never consulted.

It takes **two passes**, because the offset needed is the one in force at the answer and the
answer is not known yet. One pass gets both DST transition days wrong: midnight on
2026-03-29 is still UTC+1 even though noon that day is UTC+2. The second pass re-reads the
offset at the candidate instant and corrects it.

### IMP-03 — and why "no staff assigned" means "no slots"

Filtering strictly is a behaviour change: a service with an empty `staffServices` list now
produces nothing where it previously offered every active staff member. That is the right
reading — the public profile already hides such a service (`BookingPageContent` filters on
`staffServices.length > 0`), and `POST /client/services` auto-enrols every active staff member
when no `staffIds` are supplied, so the empty case is not the normal one.

### IMP-04 — enforced on the endpoints, not just the engine

Hiding out-of-window slots in `getAvailability` is cosmetic; the booking endpoints accept a
`startTime` directly. `checkBookingWindow()` guards both public paths.

**The staff manual-add path is deliberately left unrestricted.** Staff booking by hand are
outside this rule for the same reason they can book outside business hours — the phone rings and
the owner says yes. → [[Manual-Booking-and-Rescheduling]]

The horizon is the **end** of the 90th day, so the whole of that day is bookable rather than
being cut off at the current time of day.

### IMP-05 — disabled, not hidden

Past slots are dropped from the *available* set but not removed from the response:
`mergeWithDisabledGrid()` re-adds them as disabled entries. The customer sees the whole day with
the morning greyed out, which reads as "too late", rather than a day that appears to begin at
14:00.

### FIX-04 — and an overlap bug found alongside it

Beyond the UTC-vs-MK window, the old query used `startTime >= dayStart AND endTime <= dayEnd` —
**containment**. A booking starting at 23:30 local and running past midnight was invisible to the
engine, so its slots looked free. The query now tests overlap: `startTime < dayEnd AND
endTime > dayStart`.

## Files touched

- `packages/utils/src/datetime.ts` — `mkLocalToUtc()` rewritten; new `mkOffsetAtInstant()`,
  `mkDayRangeUtc()`, `daysAheadMK()`
- `apps/api/src/lib/booking-validation.ts` — `checkBookingWindow()`, `BookingWindowFailure`
- `apps/api/src/services/availability.service.ts` — all four engine changes; `getAvailability`
  takes an injectable `now`
- `apps/api/src/routes/public.routes.ts` — `respondOutsideWindow()` on both booking endpoints

## Impact

**Customers** can no longer book a slot in the past or more than 90 days out, and are only
offered staff who can actually perform the service.

> ⚠️ **A business whose services have no `StaffService` rows will show no availability at all.**
> This is the intended rule, but it is the one change here that can take a working booking page
> to empty. Worth a check across live businesses before this reaches production.

**Two new error codes** on the public booking endpoints: `IN_THE_PAST` and `TOO_FAR_AHEAD`,
both `400`.

**Anyone running the API on a non-UTC host** — any developer, since `apps/api` does not pin TZ —
was getting times wrong by their own offset. That is now fixed rather than merely documented.

## Docs updated

- [[Availability-Engine]] — qualification filter, booking window, past slots, the MK day window
- [[Timezone-and-Localization]] — FIX-05 rewritten; the two-pass offset explained
- [[Services-and-Staff]] — `StaffService` is now load-bearing
- [[Public-Booking-Flow]] — the two new error codes
- [[Backlog]] — IMP-03, IMP-04, IMP-05, FIX-04, FIX-05 struck; **FIX-23 added** (apps/api does
  not pin TZ in its vitest config)

## Verification

- 9 new `mkLocalToUtc` host-independence tests asserting absolute instants, plus 7 for
  `mkDayRangeUtc` (both DST transition days, month and year boundaries) and 6 for `daysAheadMK`.
- **The whole `@bookit/utils` suite was run under five host timezones** — UTC,
  America/Los_Angeles, Asia/Tokyo, Europe/Skopje and Pacific/Kiritimati — 201 passing and
  identical in each. Before the fix the same run differed between them.
- 11 `checkBookingWindow` tests covering both boundaries.
- 14 new availability tests: the qualification filter, the window at both edges, past slots
  rendered disabled, and the MK-day/overlap query shape.
- Full `pnpm turbo run test` green: 201 utils · 496 api · 84 ui · 307 web.

## Related

[[Availability-Engine]] · [[Timezone-and-Localization]] · [[Changelog-Index]] · [[Backlog]]
