---
title: Decision Index
type: decision
status: active
created: 2026-07-27
updated: 2026-12-01
tags: [adr, moc]
source: []
related: ["[[Overview]]", "[[CLAUDE]]"]
---

# Decision Index

All architecture decision records, newest first.

| ID | Decision | Status | Decided | Area |
|---|---|---|---|---|
| [[ADR-0014-Gated-Writes-Read-Only-Gated-Reads-Hidden]] | A gated write renders read-only with an explanation; a gated read is hidden — derived from the route guards, not from the capability table | ✅ accepted | 2026-12-02 | roles, design, client-portal |
| [[ADR-0013-Modules-Are-The-Unit-Of-Sale]] | Modules are what a business buys; a module grants feature keys, and all gating stays on `requireFeature()` | ✅ accepted | 2026-12-01 | modularity, entitlements, verticals |
| [[ADR-0012-Allowlisted-Demo-OTP]] | A demo OTP bypass is bounded by an allowlist, not by the environment | ✅ accepted | 2026-12-01 | otp, security, booking |
| [[ADR-0011-Erasure-Is-Anonymisation-In-Place]] | Erasure anonymises in place, driven by a declared personal-data registry; the blocklist survives it | ✅ accepted | 2026-11-28 | gdpr, privacy, data-model |
| [[ADR-0010-Single-Production-Environment]] | One environment; production, released by hand | ✅ accepted | 2026-11-27 | ci, deployment, cost |
| [[ADR-0009-Internal-Writes-Respect-Business-Policy]] | A platform admin is bound by the business's own booking policy; an override must be explicit | ✅ accepted | 2026-10-27 | api, booking, roles |
| [[ADR-0008-Deposit-Configuration-Precedence]] | The service decides whether a deposit is due; the business config supplies the default amount | ✅ accepted | 2026-10-20 | api, payments |
| [[ADR-0007-Shared-Portal-Chrome]] | Both portals share one theme scope and one set of chrome components | ✅ accepted | 2026-10-20 | web, design |
| [[ADR-0006-Dev-Prod-Environments]] | Two environments; dev deploys itself, production waits for a human | ⬛ superseded by ADR-0010 | 2026-10-16 | ci, deployment |
| [[ADR-0005-Route-Scoped-Theming]] | Theme is scoped by route and carried by CSS-variable tokens | ✅ accepted | 2026-10-13 | web, design |
| [[ADR-0004-CI-Gated-Deploys]] | CI is the only path to production | ✅ accepted (amended by ADR-0006, ADR-0010) | 2026-08-28 | ci, deployment |
| [[ADR-0003-Backend-Only-Business-Logic]] | Business logic is backend-only | ✅ accepted | inception | security, payments |
| [[ADR-0002-Slot-Granularity]] | Slot granularity = shortest active service | ✅ accepted | 2026-06-07 | availability |
| [[ADR-0001-Slot-Fit-Check]] | A service must fit entirely in the gap | ✅ accepted | 2026-06-07 | availability |

## When to write an ADR

Write one when a choice:

- has **consequences that outlive the change** — a future reader will wonder "why is it like this?"
- involved **rejected alternatives** worth remembering
- creates a **constraint** other code must respect
- **reverses** a previous decision

Do **not** write one for routine implementation choices with no lasting trade-off. Those belong
in a changelog entry. → [[Change-Logging-Protocol]]

## Format

```
05-Decisions/ADR-NNNN-Title-Case.md
```

Numbers are sequential and never reused. A superseded ADR keeps its number and its file — set
`decision_status: superseded`, add a `superseded_by:` link, and leave the reasoning intact.
Deleting the history of a decision defeats the purpose.

### Required sections

```markdown
# ADR-NNNN — Short imperative title

**Status:** accepted · **Decided:** YYYY-MM-DD

## Context      ← the problem, and why the obvious answer failed
## Decision     ← what was chosen, stated as a rule
## Consequences ← positive / negative / neutral
## Alternatives considered  ← and why they were rejected
## Related
```

## Decisions pending

Not yet decided — an ADR should be written **before** the code, because the choice shapes the
data model.

| Topic | The question | Tracked as |
|---|---|---|
| **Feature entitlement model** | Are entitlements plan-derived, per-business overrides, or both? How do entitlements compose with client preferences? What happens to data when a feature is revoked? Where are entitlements read — JWT or per-request? | [[Backlog]] FEAT-17 → FEAT-22 |

## Candidate decisions not yet recorded

Things that were clearly decided but have no ADR. Write these up when the reasoning is fresh, or
reconstruct from commits:

- **Ghost mode uses a second cookie rather than swapping the session.**
  → [[Impersonation-Ghost-Mode]]
- **`serviceSnapshot` freezes price and duration on the booking** instead of joining to the live
  service row. → [[Data-Model]]
- **Times of day are stored as MK-local strings, not UTC.**
  → [[Timezone-and-Localization]]
- **Internal roles are exempt from 2FA.** → [[Authentication-and-2FA]]
- **Routes are excluded from the coverage gate** pending service extraction.
  → [[Testing-Standards]]
- **`allowDoubleBooking` applies to staff-side writes only, never public booking.**
  → [[Manual-Booking-and-Rescheduling]]

## Related

[[Overview]] · [[Change-Logging-Protocol]] · [[CLAUDE]]
