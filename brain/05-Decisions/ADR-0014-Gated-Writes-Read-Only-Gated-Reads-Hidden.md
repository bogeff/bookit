---
title: ADR-0014 — A gated write renders read-only; a gated read is hidden
type: decision
status: active
decision_status: accepted
decided_on: 2026-12-02
created: 2026-12-02
updated: 2026-12-02
tags: [adr, web, roles, design, client-portal]
source:
  - apps/web/src/lib/client-capabilities.ts
  - apps/web/src/lib/client-capabilities.test.ts
  - apps/web/src/components/Sidebar.tsx
  - apps/api/src/routes/client.routes.ts
related:
  - "[[Roles-and-Permissions]]"
  - "[[Design-Handoff-Admin-Surfaces]]"
  - "[[ADR-0003-Backend-Only-Business-Logic]]"
  - "[[Backlog]]"
---

# ADR-0014 — A gated write renders read-only; a gated read is hidden

**Status:** accepted · **Decided:** 2026-12-02

## Context

The design handoff's **F-1** left a question open on purpose: a `clientManager` is shown Billing
and the whole Configuration group, which the API will not let them change. Hide those items, or
show them read-only with an explanation?

`Sidebar.tsx` had `const isClientAdmin = role === 'clientAdmin'` declared and never read
(**DISC-31**), which looked like an unfinished gate somebody had started and abandoned.

The obvious answer — hide what they cannot use — is wrong, and the reason only shows up in the
route guards rather than in any document. `apps/api/src/routes/client.routes.ts` carries 19
`requireRole("clientAdmin")` calls. Sorted by method, **17 are writes and 2 are reads**:

| | Gated for `clientManager` |
|---|---|
| Writes | business profile, calendar sync, services (create/edit/delete/reorder), staff (create/edit/delete/schedule), business hours, deposit, closures |
| Reads | `GET /client/business/deposit`, `GET /client/analytics` — **and nothing else** |

`GET /business`, `GET /services`, `GET /services/:id`, `GET /business/hours` and both
`/subscription` endpoints are open to a manager. So hiding Billing, Services, Availability and
Documents would take away four pages the server is happy to serve them.

## Decision

Two rules, keyed on what the API actually gates:

1. **A gated write → show the screen, disable the control, say why.** The manager keeps the page
   they are allowed to read.
2. **A gated read → hide it.** The endpoint answers 403; there is nothing to render, and an
   explanation would describe data they cannot be shown.

Exactly two things are hidden from a `clientManager`: the deposit configuration card on Services,
and the revenue and analytics tiles on the Dashboard.

The rule lives in `clientCapabilities()` in `apps/web/src/lib/client-capabilities.ts`, one flag
per gated endpoint, each named after it. No client nav item is hidden by role.

## Consequences

- **The nav needed no change at all.** The DISC-31 defect was dead code implying a gate that
  should not exist; the real work is read-only treatment on the screens, which lands with each
  one as it is rebuilt.
- **One place to change.** When a guard moves on the API, one flag moves here, and the screens
  follow. The alternative — a role check at each call site — is how `isClientAdmin` became dead
  in the first place.
- **Still cosmetic.** This decides what is worth rendering, never what is allowed. The API remains
  the security boundary → [[ADR-0003-Backend-Only-Business-Logic]].
- **It is derived from the code, not from the capability table**, which disagrees with itself on
  finance (vault R7). Re-derive it from the guards if they move.
- `changeSubscription` is **true for both roles**, matching an ungated `PUT /client/subscription`.
  That contradicts the "no finance" summary in [[Roles-and-Permissions]] and is filed as
  **DISC-34**. The UI deliberately does not invent a boundary the server will not enforce; if the
  endpoint is gated, this flag flips with it.

## Alternatives considered

- **Hide everything a manager cannot write.** Rejected: it removes four readable pages, and a
  manager who cannot open Services cannot see the prices they quote at the counter.
- **Show everything and let the API refuse.** Rejected: it teaches the user a control works and
  then refuses them, which is the complaint F-1 was filed about.
- **Derive the gates from the capability table in [[Roles-and-Permissions]].** Rejected: the table
  contradicts its own summary line, and the code outranks it.
