---
title: Availability Engine
type: domain
status: active
created: 2026-07-27
updated: 2026-10-20
tags: [booking, availability, api, utils]
source:
  - packages/utils/src/slots.ts
  - apps/api/src/services/availability.service.ts
  - apps/api/src/lib/booking-validation.ts
related:
  - "[[ADR-0001-Slot-Fit-Check]]"
  - "[[ADR-0002-Slot-Granularity]]"
  - "[[Public-Booking-Flow]]"
  - "[[Services-and-Staff]]"
  - "[[Timezone-and-Localization]]"
---

# Availability Engine

> Decides which time slots a customer may book. The most rule-dense part of Calendra —
> and the one most likely to be got wrong by a well-meaning change.

## Rules

1. **Fit-check** — a slot is bookable only if the *entire* service duration fits before the next
   blocker. A 45-min service is not offered at 10:00 when a booking starts at 10:30.
   → [[ADR-0001-Slot-Fit-Check]]
2. **Granularity = shortest active service** — the candidate grid steps by the duration of the
   business's shortest active service, *not* the chosen service and not a fixed default.
   → [[ADR-0002-Slot-Granularity]]
3. **Half-open intervals** — overlap is `start < blocker.end && end > blocker.start`.
   Touching a boundary is allowed; overflowing into it is not.
4. **Closed day → empty** — no business hours for that weekday means no slots and no disabled grid.
5. **Closure → empty** — a `BusinessClosure` covering the date returns `[]` immediately.
6. **Cancelled bookings never block.** Only `pending` and `confirmed` occupy a slot.
7. **The picker and the writer must agree.** The availability fit-check and the booking-time
   conflict check are deliberate mirrors. If they diverge, customers see slots that then fail.

## How it works

### Pipeline

```mermaid
flowchart TD
    A[GET /public/businesses/:slug/availability] --> B[Load service, verify active]
    B --> C[Compute slotIntervalMinutes<br/>= min duration of active services]
    C --> D[Load business hours → convert MK local to UTC]
    D --> E[Load breaks → convert MK local to UTC]
    E --> F{Closure covers this date?}
    F -- yes --> Z[Return empty array]
    F -- no --> G[Load active staff + schedule overrides]
    G --> H[Load non-cancelled bookings for the day]
    H --> I["generateSlots() — pure, no DB"]
    I --> J["mergeWithDisabledGrid() — add unbookable positions"]
    J --> K[Sorted slots with available true/false]
```

Orchestration lives in `apps/api/src/services/availability.service.ts`.
The maths is a pure function in `packages/utils/src/slots.ts` (`generateSlots`) — no DB, no clock,
fully unit-testable.

### The fit-check, concretely

Business opens 10:00, a booking occupies 10:30–11:00, grid granularity 15 min.

| Candidate | 15-min service | 45-min service |
|---|---|---|
| 10:00 | ✅ ends 10:15 | ❌ would end 10:45 — overlaps the 10:30 booking |
| 10:15 | ✅ ends 10:30, touches boundary | ❌ would end 11:00 — overlaps |
| 10:30 | ❌ inside the booking | ❌ inside the booking |
| 11:00 | ✅ | ✅ gap is now clear |

The question asked at every grid position is *"can I fit X minutes here?"* — including the final
run up to closing time.

### Blockers

For each staff member, the blocker set is:

- **Business breaks** (`BusinessBreak`) — apply to everyone, e.g. lunch
- **That staff member's own bookings** — `pending` or `confirmed` only

Plus the open window itself, which is either business hours for the weekday or, when present, a
`StaffScheduleOverride` for that exact date. An override with `openTime: null` means the staff
member is off — they are skipped entirely.

### The disabled grid

`generateSlots` returns only *bookable* slots. The UI, though, needs to show unbookable positions
greyed out rather than collapsing the day into a short list.

`mergeWithDisabledGrid()` therefore:
1. Dedupes available slots by start time (multi-staff would otherwise produce duplicates —
   the UI shows one button per time).
2. Walks the natural grid from open time, stepping by `slotIntervalMinutes`, while
   `start + serviceDuration <= close`.
3. Synthesises `{ available: false, staffId: "", staffName: "" }` for any position not already
   available.

On a closed day it returns early, preserving the "no slots" empty state rather than rendering an
empty grid.

## Code map

| Concern | Location |
|---|---|
| Pure slot maths | `packages/utils/src/slots.ts` → `generateSlots()` |
| DB orchestration | `apps/api/src/services/availability.service.ts` → `getAvailability()` |
| Disabled-grid synthesis | same file → `mergeWithDisabledGrid()` |
| Write-time conflict mirror | `apps/api/src/lib/booking-validation.ts` → `slotConflictWhere()` |
| MK-local → UTC conversion | `packages/utils/src/datetime.ts` → `mkLocalTimeToUtc()` |
| Public endpoint | `apps/api/src/routes/public.routes.ts` |

## Edge cases

- **Custom-slot services** — services with `durationMinutes = 0` (using `customSlots` JSON) are
  excluded from the granularity calculation. If no service qualifies, granularity falls back to
  the chosen service's own duration.
- **Zero or negative inputs** — `generateSlots` returns `[]` when either duration or interval
  is `<= 0`, rather than looping forever.
- **Closure ranges** — a `BusinessClosure` with `endDate` set covers an inclusive range;
  with `endDate: null` it is a single day. Both forms are queried.
- **Timezone** — business hours and breaks are stored as **MK local wall-clock strings**
  (`"09:00"`). They are converted to UTC per-date, so DST transitions are handled correctly.
  → [[Timezone-and-Localization]]
- **Booking day window** — the query fetches bookings with `startTime >= dayStart` *and*
  `endTime <= dayEnd` (both UTC). A booking spanning midnight UTC would fall outside this window.
  Not currently reachable given MK business hours, but worth knowing.
- **Advance limit** — `MAX_ADVANCE_BOOKING_DAYS = 90` is defined in `@bookit/config` but is not
  enforced inside the availability engine.

## What the engine refuses, before generating anything

Three guards run ahead of slot generation, all added 2026-10-20
(→ [[2026-10-20-availability-window-and-timezone]]):

| Guard | Rule |
|---|---|
| **Booking window** | The date must be today or within `MAX_ADVANCE_BOOKING_DAYS` (90). Outside that, `[]` — without touching the database. Also enforced on the two public booking endpoints as `400 IN_THE_PAST` / `400 TOO_FAR_AHEAD`, because hiding slots alone is cosmetic. The staff manual-add path is deliberately exempt. |
| **Staff qualification** | Only staff with a `StaffService` row for *this* service are considered. A service with no assignments therefore has no availability — matching the public profile, which already hides it. |
| **Past slots** | A slot whose start has passed is dropped from the *available* set, but the disabled grid re-adds it. The customer sees the whole day with the morning greyed out, rather than a business that appears to open at 14:00. |

The existing-bookings query covers the **MK** calendar day (`mkDayRangeUtc()`), not the UTC one,
and matches by **overlap** — a booking running past local midnight still occupies this day's
slots. → [[Timezone-and-Localization]]

`getAvailability(input, now)` takes an injectable clock, so all of the above is testable without
mocking time globally.

## Gaps

- The spring-forward hour (02:00–03:00 local, which does not exist) would still produce slots
  for a business open across it. No business has such hours. → [[Backlog]] FIX-06

## Related

[[Public-Booking-Flow]] · [[Manual-Booking-and-Rescheduling]] · [[Services-and-Staff]] · [[ADR-0001-Slot-Fit-Check]] · [[ADR-0002-Slot-Granularity]]
