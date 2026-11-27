---
title: ADR-0003 — Business logic is backend-only
type: decision
status: active
decision_status: accepted
decided_on: 2026-01-01
created: 2026-07-27
updated: 2026-10-20
tags: [adr, security, payments, convention]
source:
  - packages/utils/src/deposit.ts
  - apps/api/src/services/booking.service.ts
related:
  - "[[Cancellation-and-Penalties]]"
  - "[[Deposits-and-Payments]]"
  - "[[Security-Controls]]"
---

# ADR-0003 — Business logic is backend-only

**Status:** accepted · **Decided:** at project inception

## Context

Calendra handles money: deposits taken from customers, cancellation penalties owed to businesses,
and subscription fees owed to the platform. It also enforces availability, which determines
whether a business's day is bookable.

Any of these could be computed in the browser for a snappier UI. Every one of them would then be
attacker-controlled.

The frontend also runs role-based navigation — hiding menu items a `clientManager` may not use.
It would be easy to mistake that for a permission system.

## Decision

**All business logic executes server-side. The frontend displays what the API returns.**

Concretely:

1. **Never compute a cancellation penalty in the frontend.** The API returns the amount.
2. **Never compute a deposit amount in the frontend.** The API recalculates it on every request,
   even if the client sends one.
3. **Never determine availability in the frontend.** Slots come from
   `GET /public/businesses/:slug/availability`.
4. **Frontend role-gating is cosmetic.** Hiding a button is UX; the endpoint behind it enforces
   the rule. → [[Roles-and-Permissions]]
5. **Shared pure functions may be imported by the frontend for display**, but the server's answer
   is authoritative. `calculateDeposit()` in `@bookit/utils` carries this in its own comment:
   *"the API ALWAYS recalculates this server-side. The frontend may use this for display purposes
   only."*

## Consequences

**Positive**
- A tampered client cannot obtain a smaller deposit, a waived penalty, or a slot that is not free.
- One implementation of each rule, in one place — no client/server drift.
- The rules stay testable as pure functions with no browser involved. → [[Testing-Standards]]

**Negative**
- More round trips. Selecting a service to see its deposit requires the API.
- Some duplication of *display* logic (formatting, previews) between client and server.

**Neutral**
- Sharing pure functions through `@bookit/utils` gives the frontend accurate previews without
  granting it authority. The package is I/O-free precisely so it can be imported on both sides.

## Enforcement in review

When reviewing a change, treat these as defects:

- A penalty or deposit amount computed in a React component or a Next.js route handler.
- A slot list constructed or filtered client-side beyond pure presentation.
- A permission decision made *only* in the frontend, with no matching API guard.
- An API endpoint trusting a client-supplied amount instead of recomputing it.

## Known deviations

- ~~**Deposit calculation is duplicated with different rounding.**~~ **Resolved 2026-10-20.**
  The endpoint had its own inline `Math.round`, and the public booking page's deposit chip had a
  third copy — that one a genuine deviation from this ADR, since it put a *client-side* amount
  in front of the customer that could disagree with the charge. All three now go through
  `calculateDeposit()` fed by `resolveDepositConfig()`. The chip still computes for display,
  which this ADR permits, but it runs the same function rather than its own maths.
  → [[ADR-0008-Deposit-Configuration-Precedence]], [[2026-10-20-unify-deposit-and-snapshot]]
- **The recurring-appointment series is generated client-side.** The API accepts a
  `recurringGroupId` and stores one booking per request; the frontend decides the dates. Each
  individual booking is still validated server-side.
  → [[Manual-Booking-and-Rescheduling]]

## Related

[[Cancellation-and-Penalties]] · [[Deposits-and-Payments]] · [[Availability-Engine]] · [[Roles-and-Permissions]] · [[Security-Controls]]
