---
title: ADR-0008 — The service decides whether a deposit is due, the business decides the default amount
type: decision
status: active
decision_status: accepted
decided_on: 2026-10-20
created: 2026-10-20
updated: 2026-10-20
tags: [adr, deposits, payments, config]
source:
  - packages/utils/src/deposit.ts
  - apps/api/src/routes/public.routes.ts
related:
  - "[[Deposits-and-Payments]]"
  - "[[ADR-0003-Backend-Only-Business-Logic]]"
  - "[[Backlog]]"
---

# ADR-0008 — The service decides whether a deposit is due, the business decides the default amount

**Status:** accepted · **Decided:** 2026-10-20

## Context

Calendra has carried two deposit configurations since the schema was written, with **no stated
precedence between them**:

| | `DepositConfig` (per business) | `Service.*` (per service) |
|---|---|---|
| Fields | `mode`, `amount`, `deadlineHours`, `isActive` | `noShowDeposit`, `depositType`, `depositValue` |
| Who reads it | the public profile, and `calculateDeposit()` in the abstract | `POST /public/bookings/deposit` |

In practice the booking endpoint read the per-service fields and ignored `DepositConfig`
entirely — while the public profile displayed `DepositConfig` to the customer. A business could
therefore configure a business-level deposit, see it on its own public page, and never have it
charged. The business-level config was effectively decorative.

This had to be settled before DISC-01 could be fixed, because unifying the *calculation* first
requires deciding *which configuration feeds it*.

### The options

1. **Per-service only.** Delete `DepositConfig` from the booking path for good and treat it as
   display metadata. Honest about today's behaviour, but throws away a real convenience: a
   business with forty services currently has to set the same 20% on each one.
2. **Business config only.** One place, simplest model. But it forces one policy across every
   service, which is wrong — a 200 MKD trim and a 5,000 MKD treatment do not carry the same
   no-show risk.
3. **Business config as a default, service as an override — including whether it applies.** The
   business config could supply both "is a deposit required" and "how much", with the service
   able to override either.
4. **Service decides *whether*, business supplies the default *amount*.**

## Decision

**Option 4.**

```
noShowDeposit == false  →  no deposit, whatever the business config says
noShowDeposit == true   →  the service's own type+value when both are set
                           otherwise the active business config
                           otherwise no deposit
```

Implemented as `resolveDepositConfig(service, businessConfig)` in
`packages/utils/src/deposit.ts`, returning a `DepositConfig | null` that feeds the existing
`calculateDeposit()`. `deadlineHours` always comes from the business config — the service fields
have no equivalent.

## Why not option 3

Option 3 is the more "complete" override model and it is the one to reach for if this ever needs
to grow. It was rejected for one reason: **it can start charging customers for services that were
previously free.**

Any business that has an `isActive` `DepositConfig` row today — and every business gets one, it
is created at registration — would have had that policy applied to every service whose
`noShowDeposit` is `false`. That is the majority of services. A fix for a rounding discrepancy
would have silently introduced deposits across the platform.

The chosen rule is strictly safe in that direction: **the fallback never creates a deposit
requirement on its own.** No service starts charging a deposit it was not already charging. The
only behaviour change is *which amount* is used, and only for services that already required a
deposit but had no amount of their own — previously a `400 NO_DEPOSIT`, now a working charge.

## Consequences

**Good**

- The business-level config stops being decorative. What the public profile shows is now what a
  service without its own amount actually charges.
- One function answers "what deposit applies here", callable from the API and the UI, so the
  figure shown and the figure charged cannot drift. The public booking page's deposit chip now
  calls it.
- Setting a house default across many services becomes possible without touching each one.

**Bad / to watch**

- Two levels still exist. Someone reading only `Service.depositValue` can still be surprised. The
  mitigation is that nothing reads the raw fields any more — `resolveDepositConfig()` is the only
  entry point, and both are documented together in [[Deposits-and-Payments]].
- A service with `noShowDeposit: true` and no amount changes behaviour: it used to be rejected
  with `400 NO_DEPOSIT` and now charges the business default. This is the intended fix, but it is
  a behaviour change on an existing data shape.
- `deadlineHours` remains unenforced (DISC-05); this ADR decides where it is *read from*, not
  that anything acts on it.

**Revisit if** entitlements land (FEAT-17 → FEAT-22). "May this business configure deposits at
all" is a third layer, and it composes with these two rather than replacing them —
`entitled_to(deposits) AND resolveDepositConfig(...) != null`. Keep the layers separate.

## Related

[[Deposits-and-Payments]] · [[ADR-0003-Backend-Only-Business-Logic]] · [[2026-10-20-unify-deposit-and-snapshot]] · [[Decision-Index]]
