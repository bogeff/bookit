---
title: ADR-0001 — A service must fit entirely in the gap
type: decision
status: active
decision_status: accepted
decided_on: 2026-06-07
created: 2026-07-27
updated: 2026-07-27
tags: [adr, booking, availability]
source:
  - packages/utils/src/slots.ts
  - apps/api/src/lib/booking-validation.ts
related:
  - "[[Availability-Engine]]"
  - "[[ADR-0002-Slot-Granularity]]"
---

# ADR-0001 — A service must fit entirely in the gap

**Status:** accepted · **Decided:** 2026-06-07 · **Commit:** `85f9af9`

## Context

The availability engine offers candidate start times on a grid. The original rule marked a
candidate unavailable only when its **start** fell inside a blocker (an existing booking or a
break).

That is wrong for any service longer than the grid step. With the day opening at 10:00, a booking
at 10:30, and a 15-minute grid, a **45-minute** service was offered at 10:00 — even though it
would run to 10:45 and collide with the 10:30 appointment.

The customer booked it, the write succeeded (the write-time check had the same flaw), and the
business discovered a double-booking.

## Decision

**A candidate slot is bookable only when the entire service span
`[start, start + duration)` is free.**

Overlap uses a half-open test:

```
blocked  ⇔  start < blocker.end  AND  start + duration > blocker.start
```

So touching a boundary is fine — a service may end exactly when a booking starts, or start
exactly when one ends — but a service may **not** overflow into a later blocker.

The rule applies to every blocker: existing bookings, business breaks, and the closing time.
The loop condition `slotStart + serviceDurationMinutes <= closeMin` enforces the last one.

**The same predicate is mirrored at write time** in `slotConflictWhere()`:

```ts
startTime: { lt: endTime },
endTime:   { gt: startTime }
```

so the public slot picker can never offer a slot that `createBooking()` would then reject.

## Consequences

**Positive**
- Overflow double-bookings are impossible through the public flow.
- The picker and the writer cannot disagree — they implement the same inequality.
- The question asked at each grid position becomes the intuitive one: *"can I fit X minutes here?"*

**Negative**
- **Long services show fewer slots**, which can look like a bug to a business owner who sees
  "free" time on their calendar. This is correct behaviour and worth explaining in support.
- The rule interacts with granularity: a coarse grid can hide valid placements.
  → [[ADR-0002-Slot-Granularity]] addresses exactly this.

**Neutral**
- The write-time re-check is inside a transaction, so it also closes the concurrency race where
  two customers fill in details simultaneously. The loser gets `409 SLOT_CONFLICT`.

## Worked example

Day opens 10:00, booking 10:30–11:00, grid 15 min:

| Candidate | 15-min service | 45-min service |
|---|---|---|
| 10:00 | ✅ ends 10:15 | ❌ ends 10:45 — overlaps |
| 10:15 | ✅ ends 10:30 — touches, allowed | ❌ ends 11:00 — overlaps |
| 10:30 | ❌ inside the booking | ❌ inside |
| 11:00 | ✅ | ✅ |

## Alternatives considered

**Keep start-only checking, reject at write time.** Rejected — customers would routinely pick a
slot and be told no, which is a worse experience than seeing fewer options.

**Allow overflow and let the business sort it out.** Rejected — the whole point of the product is
that the calendar is trustworthy.

## Related

[[Availability-Engine]] · [[ADR-0002-Slot-Granularity]] · [[Public-Booking-Flow]]
