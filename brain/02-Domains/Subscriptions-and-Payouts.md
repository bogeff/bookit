---
title: Subscriptions and Payouts
type: domain
status: active
created: 2026-07-27
updated: 2026-12-01
tags: [subscriptions, payments, api, known-gap]
source:
  - apps/api/src/services/payout.service.ts
  - apps/api/src/routes/internal.routes.ts
  - packages/db/prisma/schema.prisma
  - apps/api/src/routes/client.routes.ts
  - packages/db/prisma/seed.ts
related:
  - "[[Deposits-and-Payments]]"
  - "[[Business-Registration-Lifecycle]]"
---

# Subscriptions and Payouts

> How Calendra makes money (subscription fees) and how businesses get theirs
> (deposits collected on their behalf, minus the fee).

> ⚠️ **Both flows are manual.** No recurring billing runs, and payouts are recorded by an admin
> after wiring money by hand.

## Rules

1. **Plans are templates; subscriptions are instances.** `SubscriptionModel` is the catalogue;
   `Subscription` is one business's enrolment.
2. **One subscription per business** — `businessId` is unique on `Subscription`.
3. **A trial is derived from the plan.** `trialDays > 0` → status `trial`, with `trialEndDate`
   and `nextBillingDate` both set to the trial end.
4. **The fee is copied, not referenced.** `Subscription.monthlyFee` snapshots
   `SubscriptionModel.monthlyPrice` at enrolment, so raising a public price does not silently
   reprice existing customers.
5. **Payouts are recorded, not executed.** A `Payout` row is bookkeeping.

## Subscription models

The public pricing catalogue, managed by internal roles.

| Field | Purpose |
|---|---|
| `name` | Plan name |
| `monthlyPrice` | MKD per month (integer) |
| `discount`, `annualDiscount` | Percentages |
| `trialDays` | Free days at signup |
| `expiryDate` | Plan stops being offered after this date |
| `features` | `String[]` — bullet list on the pricing page |
| `isActive`, `isPopular`, `sortOrder` | Display control |

**Public exposure** — `GET /api/v1/public/subscription-models` returns only models that are
`isActive` **and** whose `expiryDate` is null or in the future. This drives the marketing
pricing section (which itself can be hidden via `HomepageConfig.showPricing`).

**Management** — full CRUD plus reorder at `/api/v1/internal/config/subscription-models`.

## Subscriptions

Created in one of two ways:

```mermaid
flowchart TD
    A[Registration with selectedPlanId] --> B[Subscription created in the signup TX]
    C["Admin: PUT /internal/registrations/:id/subscription"] --> D[Upsert subscription]
    B --> E{trialDays > 0?}
    D --> E
    E -- yes --> F["status = trial<br/>trialEndDate = now + trialDays<br/>nextBillingDate = trialEnd"]
    E -- no --> G["status = active<br/>nextBillingDate = now"]
```

| Field | Notes |
|---|---|
| `plan` | Plan name, denormalised from the model |
| `status` | `active` \| `trial` \| `cancelled` (a plain string, not an enum) |
| `monthlyFee` | Snapshot of the model's price |
| `startDate`, `trialEndDate`, `nextBillingDate` | Dates |

The admin upsert **updates** `subscriptionModelId`, `plan`, and `monthlyFee` but leaves `status`
and the dates untouched on an existing row — so changing a business's plan mid-trial preserves
their trial end.

Businesses view their own at `GET /client/subscription` and can change it via
`PUT /client/subscription`.

### The plan id is not a UUID — do not validate it as one

Both plan-assignment endpoints take `subscriptionModelId` as `z.string().min(1).max(64)`, and
that is deliberate. `SubscriptionModel.id` is `String @id @default(uuid())`, so every plan
created through the admin UI has a real UUID — but the **three plans the seed creates** carry
ids written by hand (`p1000000-0000-4000-8000-000000000001` and two siblings) that have a UUID's
8-4-4-4-12 shape and a leading `p`, which is not a hex digit. Both endpoints used
`z.string().uuid()` until 2026-12-01 and therefore refused every plan a seeded database holds,
with a 400 before the handler ran: nobody, operator or owner, could assign a plan at all.

Existence is the property that matters and both handlers establish it properly — `findUnique`,
then 404 `Plan not found` — so the `uuid()` guard was only deciding which error an unknown id
got, and deciding it wrongly. The sibling `config/subscription-models` endpoints had always
taken the same identifier as `z.string().min(1)`, which is why plan *editing* worked throughout.

The seeded ids themselves are still wrong against the "all primary keys are UUIDs" invariant;
that is **DISC-28** in [[Backlog]], and it needs a migration rather than a seed edit, because the
ids are live primary keys that `Subscription.subscriptionModelId` references.
→ [[2026-12-01-plan-assignment-rejected-seeded-plans]]

## Payouts

Calendra collects deposits on a business's behalf, then periodically wires them over, minus the
subscription fee.

```mermaid
flowchart LR
    A[Deposits collected in period] --> C[Admin reviews]
    B[Subscription monthly fee] --> C
    C --> D["Payout row: depositsCollected, subscriptionFee, amountSent"]
    D --> E[Money wired manually]
    E --> F["status: pending → completed"]
```

### The reconciliation query

`getDepositSummary(businessId, from, to)` in `apps/api/src/services/payout.service.ts`:

- Aggregates `Payment.amount` where `type = "deposit"`, `status = "completed"`, and
  `createdAt` falls in the range, joined to bookings of this business.
- **The end date is pushed to end-of-day** (`23:59:59.999`) so the same calendar date is
  inclusive — a period ending "31 July" includes all of 31 July.
- Returns the current subscription fee, plan, and status alongside.

### The Payout record

| Field | Meaning |
|---|---|
| `periodFrom`, `periodTo` | The window reconciled |
| `depositsCollected` | Total deposits held for the business |
| `subscriptionFee` | What Calendra keeps |
| `amountSent` | What was actually wired — **entered by the admin, not computed** |
| `status` | `pending` \| `completed` |
| `notes` | Free text |

`amountSent` is deliberately not `depositsCollected - subscriptionFee`; the admin may adjust for
partial payments, corrections, or carried balances.

### Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/internal/payouts` | List all, newest first |
| `POST` | `/internal/payouts` | Record one |
| `GET` | `/internal/businesses/:id/deposit-summary` | Reconciliation figures |
| `GET` | `/internal/subscriptions` | All subscriptions |
| `GET` | `/client/payouts` *(UI page)* | A business's own payouts |

`Decimal` → `Number` conversion happens once in the service layer so route handlers and the UI
never deal with Prisma's `Decimal` type.

## Code map

| Concern | Location |
|---|---|
| Payout service | `apps/api/src/services/payout.service.ts` |
| Payout endpoints | `apps/api/src/routes/internal.routes.ts` |
| Plan CRUD | same → `/config/subscription-models` |
| Public pricing | `apps/api/src/routes/public.routes.ts` |
| Client subscription | `apps/api/src/routes/client.routes.ts` |
| Internal UI | `apps/web/src/app/(internal)/internal/payouts/`, `.../subscriptions/` |
| Client UI | `apps/web/src/app/(client)/client/payouts/`, `.../finance/billing/` |
| Seed data | `packages/db/prisma/seed-pricing.ts` |

## Edge cases

- **No billing engine.** `nextBillingDate` is set and never advanced; nothing charges anyone.
  Invoicing is entirely out-of-band.
- **`status` is an unconstrained string.** `"active" | "trial" | "cancelled"` is convention,
  not a DB enum — a typo would be accepted.
- **Trials never expire automatically.** Nothing transitions `trial` → `active` at
  `trialEndDate`.
- **`PayoutLog` vs `Payout`** — two models for the same concept. `PayoutLog` (with `markedBy`)
  is legacy and unused; `Payout` is current.
- **`BusinessBalance` is inert** — created at registration, never updated. Reconciliation reads
  `Payment` rows directly. → [[Deposits-and-Payments]]
- **Deposits only exist on one path.** Since only `POST /public/bookings/deposit` creates
  `Payment` rows, a business that does not use per-service deposits reconciles to zero.

## Gaps

- No recurring billing or invoice generation.
- No automatic trial expiry.
- Duplicate/legacy payout models (`PayoutLog`).
- `amountSent` is unvalidated against the computed difference.
- The three seeded plan ids are not valid UUIDs (DISC-28).

## Related

[[Deposits-and-Payments]] · [[Business-Registration-Lifecycle]] · [[Analytics]]
