---
title: Cancellation and Penalties
type: domain
status: active
created: 2026-07-27
updated: 2026-07-27
tags: [booking, payments, api, utils]
source:
  - packages/utils/src/deposit.ts
  - packages/config/src/booking.ts
  - apps/api/src/services/booking.service.ts
  - apps/api/src/routes/client.routes.ts
related:
  - "[[Public-Booking-Flow]]"
  - "[[Deposits-and-Payments]]"
  - "[[ADR-0003-Backend-Only-Business-Logic]]"
---

# Cancellation and Penalties

> What a customer owes when they cancel, decided purely by how much notice they gave.
> **Always computed server-side.**

## Rules

1. **Three time windows**, measured from *now* to `booking.startTime`:

   | Notice given | Tier | Charge |
   |---|---|---|
   | **> 24h** | `free` | Nothing |
   | **12–24h** | `late` | 50% of the service price *(configurable in Phase 5)* |
   | **< 12h** | `no_show` | 100% of the service price |

2. **Business-initiated cancellations are always free.** Staff cancelling via the client portal
   sets `penaltyAmount: 0` unconditionally.
3. **Rounding favours the business** — `Math.ceil`, so 50% of 999 MKD is 500, not 499.
4. **Free-price services are free to cancel.** `servicePrice <= 0` short-circuits to `free`.
5. **The price comes from the snapshot**, not the live `Service` row — so a later price change
   never alters an existing booking's penalty.
6. **Cancellation is soft.** Status becomes `cancelled`; the row is never deleted.

## How it works

### The pure function

`calculateCancellationPenalty()` in `packages/utils/src/deposit.ts` — no DB, no clock. The caller
supplies `hoursUntilAppointment`, which makes the same logic reusable in tests, in customer-facing
display, and at the cancellation endpoint.

```mermaid
flowchart TD
    A[servicePrice, hoursUntilAppointment] --> B{price ≤ 0?}
    B -- yes --> F["free · 0"]
    B -- no --> C{hours ≥ 24?}
    C -- yes --> F
    C -- no --> D{hours < 12?}
    D -- yes --> N["no_show · full price"]
    D -- no --> L["late · ceil(price × 50%)"]
```

Returns `{ amount, tier }` where tier is `"free" | "late" | "no_show"`.

### Boundaries

The comparisons are `>= freeWindowHours` and `< penaltyWindowHours`, so:

- exactly **24.0h** → `free`
- exactly **12.0h** → `late` (not `no_show`)

### Configuration

`packages/config/src/booking.ts`:

| Constant | Value |
|---|---|
| `CANCELLATION_FREE_WINDOW_HOURS` | 24 |
| `CANCELLATION_PENALTY_WINDOW_HOURS` | 12 |
| `CANCELLATION_LATE_PENALTY_PERCENT_DEFAULT` | 50 |

The windows are parameters of the function, not constants inside it — tests pin specific
scenarios without depending on shipping defaults, and Phase 5 can make them per-business without
touching the maths.

## The three cancellation paths

| Path | Endpoint | Initiator | Penalty |
|---|---|---|---|
| **Customer self-serve** | `DELETE /public/bookings/:token` | `customer` | Computed by window |
| **Business cancels (with SMS)** | `PATCH /client/appointments/:id` `{ status: "cancelled", sendSmsNotification: true }` | `business` | 0 |
| **Business cancels (quiet)** | `DELETE /client/appointments/:id` | `business` | 0 |

### Customer self-serve

`cancelBookingByToken()` in `apps/api/src/services/booking.service.ts`:

1. Look up by `bookingToken` (from the confirmation SMS) — the token is the credential.
2. Reject if already `cancelled`, or if `completed`.
3. Compute hours remaining and the penalty.
4. Update: `status: cancelled`, `cancelledAt`, `cancellationInitiator: "customer"`,
   `penaltyAmount` (or `null` when zero).
5. Send `BOOKING_CANCELLED_BY_CUSTOMER` SMS, fire-and-forget.

### Business-side

In `apps/api/src/routes/client.routes.ts`. The `initiator` field is set from whether an SMS was
requested — `sendSmsNotification: true` records `business`, otherwise `customer`. Both write
`penaltyAmount: 0`.

When SMS is requested, the customer receives `BOOKING_CANCELLED_BY_BUSINESS` with the date
formatted in Macedonian (`mk-MK`, `Europe/Skopje`).

## Code map

| Concern | Location |
|---|---|
| Penalty maths | `packages/utils/src/deposit.ts` → `calculateCancellationPenalty()` |
| Window constants | `packages/config/src/booking.ts` |
| Customer cancel | `apps/api/src/services/booking.service.ts` → `cancelBookingByToken()` |
| Business cancel | `apps/api/src/routes/client.routes.ts` |
| Persisted fields | `Booking.cancelledAt`, `.cancellationInitiator`, `.penaltyAmount` |

## Edge cases

- **The penalty is recorded, never collected.** `penaltyAmount` is written to the booking, but no
  `Payment` row of `type: "penalty"` is created and no charge is attempted. The `PaymentType`
  enum has a `penalty` member ready for it. → [[Deposits-and-Payments]]
- **Deposits and penalties do not interact.** A paid deposit is not offset against a penalty.
- **`no_show` status vs `no_show` tier** — `BookingStatus.no_show` exists in the schema but is
  never set by any code path. The penalty *tier* named `no_show` is unrelated to it.
- **Snapshot shape differs by path.** Public bookings store `price` as a string
  (`service.price.toString()`); manual bookings store it as a number. `cancelBookingByToken`
  uses `parseFloat`, which handles both.

## Gaps

- No collection mechanism for penalties.
- Per-business configurable percentages (Phase 5) not built — the 50% default is global.
- No customer-facing preview of the penalty before confirming a cancellation.

## Related

[[Public-Booking-Flow]] · [[Deposits-and-Payments]] · [[Manual-Booking-and-Rescheduling]] · [[Notifications]]
