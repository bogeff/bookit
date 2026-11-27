---
title: Manual Booking and Rescheduling
type: domain
status: active
created: 2026-07-27
updated: 2026-10-27
tags: [booking, api, tenancy]
source:
  - apps/api/src/routes/client.routes.ts
  - apps/api/src/routes/internal.routes.ts
  - apps/api/src/lib/booking-validation.ts
  - packages/config/src/sms.ts
related:
  - "[[ADR-0009-Internal-Writes-Respect-Business-Policy]]"
  - "[[Public-Booking-Flow]]"
  - "[[Notifications]]"
  - "[[Availability-Engine]]"
  - "[[Multi-Tenancy]]"
---

# Manual Booking and Rescheduling

> Staff-side appointment management: adding a walk-in, moving an appointment, editing details.
> OTP is bypassed here — staff presence *is* the trust signal.

## Rules

1. **OTP is skipped.** This is bypass case #2. Staff are authenticated and tenant-scoped already.
2. **Double-booking is refused by default.** Manual add is held to the same no-overlap rule as
   public booking — unless the business sets `allowDoubleBooking: true`. This holds on **every**
   staff-side write path, the internal one included, as of 2026-10-27.
3. **A reschedule re-checks conflicts; a field edit does not.** Changing name, phone, or notes
   skips the check, so an already-overlapping booking stays editable.
4. **A moved start time texts the customer**, on both paths, when the caller asks for it.
   A reassignment or a duration change does not. → [[Notifications]]
5. **A booking never conflicts with itself.** `slotConflictWhere` takes `excludeBookingId`.
6. **The client paths are tenant-scoped.** Service, staff, and the booking itself must belong
   to the caller's `businessId`. The internal endpoint is the exception — internal roles carry
   none, so it reaches any tenant and reads what it needs from the booking. → [[Multi-Tenancy]]
7. **Check and write are atomic**, inside `prisma.$transaction`.
8. **Both `clientAdmin` and `clientManager`** may create, edit, and cancel appointments.
9. **A platform admin is bound by the business's policy, not exempt from it.** The internal
   endpoint reads `allowDoubleBooking` from the booking's own business and can be refused with a
   409 like anyone else. → [[ADR-0009-Internal-Writes-Respect-Business-Policy]]

## How it works

### Creating — `POST /api/v1/client/appointments`

```mermaid
flowchart TD
    A[Validate body] --> B[Service belongs to business + active?]
    B --> C{staffId supplied?}
    C -- no --> D[Pick oldest active staff member]
    C -- yes --> E[Verify staff belongs to business]
    D --> F
    E --> F["mkLocalToUtc(date, time) → startTime"]
    F --> G["endTime = start + service.durationMinutes"]
    G --> H[BEGIN TRANSACTION]
    H --> I{allowDoubleBooking?}
    I -- false --> J{Overlap exists?}
    J -- yes --> K[409 SLOT_CONFLICT]
    J -- no --> L[Create booking]
    I -- true --> L
    L --> M[COMMIT → audit → onboarding check]
```

Notable details:

- **Times arrive as MK-local** (`date: "2026-07-27"`, `time: "14:30"`) and are converted with
  `mkLocalToUtc()`. → [[Timezone-and-Localization]]
- **Staff is optional** — omitting it assigns the oldest active staff member.
  Returns `400 NO_STAFF` if the business has none.
- **Status is `confirmed` immediately**; no pending state.
- **`recurringGroupId`** may be passed to tie a series together. The API stores it; generating
  the series is the frontend's job.
- **No SMS is sent** on manual add — unlike the public path.

### Editing — `PATCH /api/v1/client/appointments/:id`

The endpoint has two distinct paths.

**Cancellation path** — when `status: "cancelled"` is present:
sets `cancelledAt`, `penaltyAmount: 0`, and an initiator derived from whether an SMS was
requested. → [[Cancellation-and-Penalties]]

**Field-update path** — recomputes the time window when relevant:

| Changed | Effect |
|---|---|
| `serviceId` | New snapshot; duration from the new service; recomputes `endTime` |
| `date` / `time` | Recomputes `startTime` and `endTime` |
| `durationMinutes` | Overrides duration (15–480 min), and the snapshot's `durationMinutes` follows — on both branches, including when the service changed too |
| name / phone / notes | No time change |

Then the **`slotChanged`** test decides whether to re-check conflicts:

```ts
const timeMoved = startTime.getTime() !== existing.startTime.getTime();
const slotChanged =
  effectiveStaffId !== existing.staffId ||
  timeMoved ||
  endTime.getTime() !== existing.endTime.getTime();
```

Only when true does the transaction run the conflict query — and it passes `existing.id` as
`excludeBookingId` so the booking does not collide with its own old slot.

This is deliberate: a booking that already overlaps (created before the rule, or under
`allowDoubleBooking`) must remain editable for its non-time fields.

**`timeMoved` is the narrower test inside it**, and it is what decides whether the customer is
told. `slotChanged` covers three things; only the start instant appears in the message, so a
reassignment or a duration change re-checks the slot and stays silent. Conditions and rationale:
[[Notifications]] § *The reschedule notification*.

### The `allowDoubleBooking` flag

`Business.allowDoubleBooking`, default `false`.

| Value | Public booking | Manual add | Reschedule |
|---|---|---|---|
| `false` (default) | ❌ blocked | ❌ blocked | ❌ blocked |
| `true` | ❌ still blocked | ✅ allowed | ✅ allowed |

**The *Reschedule* column covers both reschedule endpoints** — the client one and the internal
one. That was not true until 2026-10-27: the internal handler consulted the flag nowhere and ran
no conflict query, so this table was a claim about one of the two paths while reading as a claim
about the product. → [[2026-10-27-internal-reschedule-conflict-check]], DISC-18

The public path **never** honours the flag — a customer can never take an occupied slot. The flag
exists so a business's own staff can deliberately overlap (two chairs, a quick add-on) when they
know their capacity.

**Where it is configured** — `/client/config/availability`, in the "Booking rules" card. The
control is presented inverted: a switch labelled **"Do not allow double booking"** that is **ON**
when `allowDoubleBooking` is `false`. Since the column defaults to `false`, overbooking is
blocked out of the box and a business must deliberately opt in.

The card swaps its description depending on state (`noDoubleBookingOnDesc` /
`noDoubleBookingOffDesc` in `LanguageContext.tsx`, all three locales), and the "off" copy states
explicitly that online booking is unaffected.

Saving goes through `PATCH /client/business`, which is **`clientAdmin`-only** — but the sidebar
does not gate the Configuration section, so a `clientManager` can reach the page and click a
control that will always fail. → [[Backlog]] FIX-11

## Code map

| Concern | Location |
|---|---|
| Create | `apps/api/src/routes/client.routes.ts` → `POST /appointments` |
| Edit / cancel | same → `PATCH /appointments/:id` |
| Quiet cancel | same → `DELETE /appointments/:id` |
| Internal reschedule | `apps/api/src/routes/internal.routes.ts` → `PATCH /appointments/:id` |
| Conflict predicate | `apps/api/src/lib/booking-validation.ts` → `slotConflictWhere()` |
| Local→UTC | `packages/utils/src/datetime.ts` → `mkLocalToUtc()` |
| Schedule UI | `apps/web/src/app/(client)/client/schedule/page.tsx` |
| Appointments UI | `apps/web/src/app/(client)/client/business/appointments/page.tsx` |
| Internal appointments UI | `apps/web/src/app/(internal)/internal/appointments/page.tsx` |

## Edge cases

- **No availability check** — manual add checks only for *conflicts*. Staff may book outside
  business hours, during a break, or on a closure date. Intentional: the phone rings at 19:00 and
  the owner says yes.
- **`customerPhone` is not normalised** on the manual path. The public path runs
  `normalizePhone()`; this one stores what was typed. → [[Backlog]] IMP-10
- **Cancelled bookings cannot be edited** — the lookup filters `status: { not: "cancelled" }`,
  so a cancelled appointment returns 404.
- **Internal admins have a parallel endpoint** — `PATCH /api/v1/internal/appointments/:id`,
  which is **not tenant-scoped**: internal roles carry no `businessId`, so anything it needs
  about the business is read from the booking. It now matches this path on the three things that
  matter — `mkLocalToUtc()` for the conversion (fixed 2026-10-26 →
  [[2026-10-26-internal-reschedule-timezone]]), the overlap check inside a transaction honouring
  `allowDoubleBooking` (fixed 2026-10-27 →
  [[2026-10-27-internal-reschedule-conflict-check]]), and a fallback to the stored half when only
  `date` or only `time` is sent.
  **It is still narrower on purpose-or-not:** it accepts no `staffId`, `serviceId` or
  `durationMinutes`, so an internal admin can move an appointment in time but cannot reassign
  or re-service it, and it validates its body with a raw cast rather than a zod schema — the only
  endpoint in that router that does. → [[Backlog]] DISC-21, IMP-35
- **A moved customer is told — if someone asks for it.** Both paths send
  `BOOKING_RESCHEDULED` when the start instant changes and the caller passed
  `sendSmsNotification` (2026-10-26 → [[2026-10-26-reschedule-sms]]). Two things follow from the
  opt-in: a reschedule with the flag absent is still silent, and **no UI sends the flag on a
  reschedule yet** — every place the web app sends it is a cancel modal, so today the capability
  has no checkbox in front of it. → [[Backlog]] FEAT-31
- **The snapshot is written and read through one pair of helpers** —
  `makeServiceSnapshot()` / `readServiceSnapshot()` in `@bookit/utils`. Do not build the object
  inline; the two write paths disagreeing about `price` was DISC-03.
  → [[2026-10-20-unify-deposit-and-snapshot]]

## Related

[[Public-Booking-Flow]] · [[Availability-Engine]] · [[Cancellation-and-Penalties]] · [[Multi-Tenancy]] · [[Audit-Logging]]
