---
title: One deposit calculation, one snapshot shape
type: change
status: active
created: 2026-10-20
updated: 2026-10-20
change_type: fix
scope: api
commit: 4a00e0f
tags: [deposits, payments, booking, data-model, analytics]
source:
  - packages/utils/src/deposit.ts
  - packages/utils/src/snapshot.ts
  - apps/api/src/routes/public.routes.ts
  - apps/api/src/routes/client.routes.ts
  - apps/api/src/routes/internal.routes.ts
  - apps/api/src/services/booking.service.ts
related:
  - "[[Deposits-and-Payments]]"
  - "[[Data-Model]]"
  - "[[Manual-Booking-and-Rescheduling]]"
  - "[[Backlog]]"
---

# One deposit calculation, one snapshot shape

**Type:** fix · **Scope:** api · **Commit:** `4a00e0f` · **Date:** 2026-10-20

Closes **DISC-01**, **DISC-02**, **DISC-03**, **DISC-12**.

## What changed

Four related data-correctness defects, all in the path between a service and the
money or history recorded against a booking.

**DISC-01 — two deposit calculations became one.** `POST /public/bookings/deposit`
computed the charge inline with `Math.round` and no price clamp, while
`calculateDeposit()` in `@bookit/utils` used `Math.ceil` and clamped a fixed deposit
to the service price. The endpoint now calls the helper.

**DISC-02 — the two deposit configurations now have a stated precedence.**
`resolveDepositConfig()` in `@bookit/utils` encodes it: `Service.noShowDeposit`
decides *whether* a deposit is due, the amount comes from the service's own
`depositType`/`depositValue` when both are set, and falls back to the business-level
`DepositConfig` when they are not.

**DISC-03 — `serviceSnapshot` has one writer and one reader.**
`makeServiceSnapshot()` always writes `price` as a number; `readServiceSnapshot()`
reads both that and the legacy string rows.

**DISC-12 — the duration override keeps the snapshot in step.**
`PATCH /client/appointments/:id` with `durationMinutes` moved `endTime` but left
`serviceSnapshot.durationMinutes` at its old value.

## Why

Each one could produce a wrong number rather than a wrong screen.

- The deposit divergence is small but real: 10% of 24 MKD is **3** via the helper and
  **2** via the endpoint, and a fixed deposit above the service price was charged in
  full rather than capped.
- The two deposit configs had **no stated precedence** anywhere, so the next person to
  touch the deposit path had no way to know which one wins.
- The snapshot type variance was the worst of the four, because it was already
  causing a **live bug**. `GET /internal/businesses` read the price with
  `parseFloat(snapshot.price ?? "0")` on a type annotated `{ price?: string }`. Every
  number-typed row — the entire manual-booking path and the whole seed — parsed to
  `0`. Per-business earnings on the internal businesses list have been
  under-reporting for as long as manual bookings have existed.
- The duration desync rendered an appointment at its old length after a staff member
  shortened or extended it.

### The precedence rule, and why that way round

The fallback **never creates a deposit requirement on its own**. A service with
`noShowDeposit: false` stays free to book no matter what the business config says.
The alternative — letting an active business config impose a deposit on every service
— would have silently started charging customers for services that had never required
one. Whether a deposit is worth asking for is a per-service judgement: a 200 MKD trim
and a 5,000 MKD treatment do not carry the same no-show risk.

### Why the snapshot reader returns 0 and not NaN

An unparseable price becomes `0`, which flows through the penalty maths as a free
cancel. `NaN` would be written to `Booking.penaltyAmount` as garbage. Zero is the
direction that cannot overcharge a customer.

## Files touched

- `packages/utils/src/deposit.ts` — added `resolveDepositConfig()` and `ServiceDepositFields`
- `packages/utils/src/snapshot.ts` — **new**; `makeServiceSnapshot()`, `readServiceSnapshot()`, `ServiceSnapshot`
- `packages/utils/src/index.ts` — export the new module
- `apps/api/src/routes/public.routes.ts` — deposit endpoint routes through the helper
- `apps/api/src/services/booking.service.ts` — writes and reads the snapshot through the shared pair
- `apps/api/src/routes/client.routes.ts` — same, plus the DISC-12 duration sync
- `apps/api/src/routes/internal.routes.ts` — same; fixes the 0 MKD earnings read
- `apps/web/.../business/appointments/page.tsx`, `.../business/bookings/page.tsx`, `.../schedule/page.tsx` — read via the shared reader
- `apps/web/.../book/[businessSlug]/BookingPageContent.tsx` — the deposit chip was a **third** copy of the maths, with `Math.round`; now uses the helper so the displayed figure matches the charged one

## Impact

**Customers** may be charged 1 MKD more on a fractional percentage deposit than
before, and are no longer overcharged when a fixed deposit exceeds the service price.
The deposit shown on the booking page now always matches the deposit charged.

**Internal admins** will see per-business earnings jump on
`GET /internal/businesses` — this is the figure becoming correct, not inflating.
Anyone who has been reading that number historically should know it was low.

**No migration.** Legacy string-priced snapshot rows stay in the table and are read
correctly; nothing is backfilled.

## Docs updated

- [[Deposits-and-Payments]] — precedence rule documented, the "two calculations" warning
  replaced, `## Gaps` reduced
- [[Data-Model]] — `serviceSnapshot` shape is now canonical
- [[Manual-Booking-and-Rescheduling]] — duration override no longer desyncs
- [[Backlog]] — DISC-01, DISC-02, DISC-03, DISC-12 struck

## Verification

- `packages/utils` — 12 new tests covering the precedence table and the snapshot
  reader/writer, including the legacy string row and the `"500" + 500 === "500500"`
  concatenation case. 178 pass.
- `apps/api` — 3 new regression tests: the snapshot write is a number; a
  number-priced snapshot yields the same penalty as a string one; an unreadable
  price is a free cancel and never `NaN`.
- Full `pnpm turbo run test` green.

## Related

[[Deposits-and-Payments]] · [[Data-Model]] · [[Cancellation-and-Penalties]] · [[Changelog-Index]]
