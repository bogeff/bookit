---
title: Deposits and Payments
type: domain
status: active
created: 2026-07-27
updated: 2026-10-20
tags: [payments, booking, api, known-gap]
source:
  - packages/utils/src/deposit.ts
  - apps/api/src/routes/public.routes.ts
  - packages/db/prisma/schema.prisma
related:
  - "[[Cancellation-and-Penalties]]"
  - "[[Subscriptions-and-Payouts]]"
  - "[[ADR-0003-Backend-Only-Business-Logic]]"
---

# Deposits and Payments

> A deposit is the alternative trust signal to an OTP: money paid up front proves the customer
> is real. It also protects the business against no-shows.

> ⚠️ **Status: partially built.** Deposit *calculation* and *recording* work. The Casys
> processor is not integrated — `PAYMENT_MOCK=true` and no charge is ever attempted.

## Rules

1. **Deposits are computed server-side, always.** The frontend displays what the API returns.
   → [[ADR-0003-Backend-Only-Business-Logic]]
2. **Two modes** — `fixed` (flat MKD) or `percentage` (of the service price).
3. **A fixed deposit never exceeds the price.** `Math.min(amount, servicePrice)`.
4. **A percentage is clamped to 0–100** and rounded **up**.
5. **Paying a deposit bypasses OTP.** This is bypass case #1. → [[OTP-Verification]]
6. **No raw card data is ever stored.** All processing goes behind the Casys abstraction.

## Two levels of configuration

Deposits are configured in two places, and the two answer different questions.

| | `DepositConfig` (per business) | `Service.noShowDeposit` (per service) |
|---|---|---|
| Grain | one row per business | per service |
| Fields | `mode`, `amount`, `deadlineHours`, `isActive` | `noShowDeposit`, `depositType`, `depositValue` |
| Answers | *how much, by default* | *whether at all* — and optionally how much |
| Managed at | `GET/PUT /client/business/deposit` (`clientAdmin`) | the service form |

### The precedence rule

`resolveDepositConfig(service, businessConfig)` in `packages/utils/src/deposit.ts` is the single
place this is decided:

```mermaid
flowchart TD
    A[service, businessConfig] --> B{service.noShowDeposit?}
    B -- false --> N["null — no deposit due"]
    B -- true --> C{"depositType AND depositValue set?"}
    C -- yes --> D["the service's own mode + amount<br/>(deadlineHours from the business config)"]
    C -- no --> E{"active business config?"}
    E -- yes --> F[the business config]
    E -- no --> N
```

1. **The service decides whether a deposit is due at all.** `noShowDeposit: false` means free to
   book, whatever the business config says.
2. **The amount** comes from the service's own `depositType`/`depositValue` when both are set.
3. **Otherwise it falls back** to the business-level `DepositConfig`, when that row exists and is
   `isActive`.
4. **`deadlineHours` is only ever configured at business grain** — the service fields have no
   equivalent. (It is still enforced nowhere → DISC-05.)

> The fallback **never creates a deposit requirement on its own**. Letting an active business
> config impose a deposit on every service would silently start charging customers for services
> that had never required one. Whether a deposit is worth asking for is a per-service judgement:
> a 200 MKD trim and a 5,000 MKD treatment do not carry the same no-show risk.
> → [[ADR-0008-Deposit-Configuration-Precedence]]

## Calculation

### The pure helper

`calculateDeposit(servicePrice, config)` in `packages/utils/src/deposit.ts`:

```mermaid
flowchart TD
    A[servicePrice, config] --> B{mode}
    B -- fixed --> C["min(config.amount, servicePrice)"]
    B -- percentage --> D["clamp(amount, 0, 100)"]
    D --> E["ceil(price × pct / 100)"]
```

### One calculation, everywhere

`POST /public/bookings/deposit` resolves the config, then calls the helper. **There is no second
copy of the maths**, on the server or the client — the deposit chip on the public booking page
runs the same two functions, so the figure a customer is shown is the figure they are charged.

> **Historical note.** Until 2026-10-20 the endpoint computed its own charge with `Math.round`
> and no clamp, and the booking page's chip had a *third* copy. They diverged on fractional
> results below `.5` (10% of 24 MKD → `ceil` 3, `round` 2) and a fixed deposit above the service
> price was charged in full rather than capped.
> → [[2026-10-20-unify-deposit-and-snapshot]]

## The deposit booking flow

```mermaid
sequenceDiagram
    participant C as Customer
    participant A as API
    participant DB as Postgres

    C->>A: POST /public/bookings/deposit
    A->>DB: Phone banned? → 403
    A->>DB: checkBookable() → 404 / 403 ONLINE_BOOKING_DISABLED
    A->>DB: Service active? → 404
    A->>DB: Load the business DepositConfig
    A->>A: resolveDepositConfig() → null? → 400 NO_DEPOSIT
    A->>A: calculateDeposit(price, config)
    A->>DB: createBooking() in TX (conflict check inside)
    A->>DB: Create Payment {type: deposit, status: completed}
    A-->>C: 201 + depositCharged
```

**No OTP, no booking token.** The deposit is the trust signal.

The `Payment` row is written as `status: "completed"` with `processedAt: now` — i.e. the system
records the deposit as collected without any processor actually charging it. That is the mock
behaviour; wiring Casys means inserting the real charge before this write.

## The Payment model

| Field | Notes |
|---|---|
| `bookingId` | Unique — at most **one** payment per booking |
| `type` | `deposit` \| `penalty` |
| `amount` | `Decimal(10,2)` |
| `status` | `pending` \| `completed` \| `failed` \| `refunded` |
| `casysSessionId`, `casysReference` | Processor handles — currently always null |
| `processedAt` | Set when completed |

**`bookingId` being unique is a real constraint**: a booking cannot carry both a deposit and a
penalty. Collecting penalties will require relaxing it.

## Code map

| Concern | Location |
|---|---|
| Pure calculation | `packages/utils/src/deposit.ts` → `calculateDeposit()` |
| Which config applies | `packages/utils/src/deposit.ts` → `resolveDepositConfig()` |
| Deposit booking | `apps/api/src/routes/public.routes.ts` → `POST /bookings/deposit` |
| Business config | `apps/api/src/routes/client.routes.ts` → `GET/PUT /business/deposit` |
| Config UI | `apps/web/src/app/(client)/client/settings/DepositConfigForm.tsx` |
| Reconciliation | `apps/api/src/services/payout.service.ts` → `getDepositSummary()` |
| Env | `CASYS_*`, `PAYMENT_MOCK` → [[Environment-Variables]] |

## Edge cases

- **`deadlineHours` is unused.** `DepositConfig.deadlineHours` ("deposit must be paid N hours
  before the appointment") is stored and displayed but enforced nowhere.
- **`BusinessBalance` is dead.** Created at registration with `0`, never incremented.
  Reconciliation goes through `Payment` aggregation instead.
- **`PayoutLog` is dead too** — superseded by the `Payout` model. → [[Subscriptions-and-Payouts]]
- **Penalties are never charged.** `PaymentType.penalty` exists; no code creates one.
  → [[Cancellation-and-Penalties]]
- **No refund path.** `PaymentStatus.refunded` exists with no code to set it.

## Gaps

- Casys integration entirely absent — abstraction layer only. → [[Backlog]] FEAT-01
- `deadlineHours` unenforced. → [[Backlog]] DISC-05

## Related

[[Cancellation-and-Penalties]] · [[Subscriptions-and-Payouts]] · [[Public-Booking-Flow]] · [[OTP-Verification]]
