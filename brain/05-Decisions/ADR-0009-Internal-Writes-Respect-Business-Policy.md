---
title: ADR-0009 — A platform admin is bound by the business's own booking policy
type: decision
status: active
decision_status: accepted
decided_on: 2026-10-27
created: 2026-10-27
updated: 2026-10-27
tags: [adr, booking, rescheduling, internal-portal, roles]
source:
  - apps/api/src/routes/internal.routes.ts
  - apps/api/src/routes/client.routes.ts
  - apps/api/src/lib/booking-validation.ts
related:
  - "[[Manual-Booking-and-Rescheduling]]"
  - "[[Roles-and-Permissions]]"
  - "[[ADR-0001-Slot-Fit-Check]]"
  - "[[2026-10-27-internal-reschedule-conflict-check]]"
  - "[[Backlog]]"
---

# ADR-0009 — A platform admin is bound by the business's own booking policy

**Status:** accepted · **Decided:** 2026-10-27

## Context

Calendra has two endpoints that move an existing appointment:

| | `PATCH /client/appointments/:id` | `PATCH /internal/appointments/:id` |
|---|---|---|
| Caller | `clientAdmin`, `clientManager` | `internalAdmin`, `internalManager` |
| Tenant-scoped | yes, by `tenantGuard` | no — internal roles carry no `businessId` |
| Overlap re-checked on a move | yes, unless `allowDoubleBooking` | **no, never** |

The internal one wrote the new window straight through: no transaction, no conflict query, and
`Business.allowDoubleBooking` never read. A platform admin could therefore stack two appointments
on one staff member at a business that had deliberately switched overbooking **off** — and the
business would discover it when two customers arrived for the same chair. Nothing in the product
had ever said internal staff were exempt; the flag table in [[Manual-Booking-and-Rescheduling]]
claimed the rule held on every reschedule path, and it simply did not hold here. → [[Backlog]]
DISC-18

The question the fix forced: **whose policy governs a write made by the platform operator on a
business's behalf?** Both answers are defensible. A support agent moving an appointment for a
customer on the phone has a real reason to want the move to go through regardless. A business that
turned overbooking off has an equally real expectation that nothing will double-book its staff.

The asymmetry that settles it: the business is the party that **lives with the consequence**, and
it is the only party that has stated a policy at all. `allowDoubleBooking` is a capacity
statement — *two chairs, a quick add-on, we know what we can absorb*. An internal admin has no
knowledge of that capacity and no field in which to express one.

## Decision

**The business's `allowDoubleBooking` flag decides, never the caller's role.**

`PATCH /internal/appointments/:id` runs the same check its client twin does, reading the flag from
the **booking's own** business rather than from the JWT (internal roles have no `businessId`):

```
window moved?  ──no──→  write, unchecked
      │
     yes
      ▼
business.allowDoubleBooking?  ──true──→  write, unchecked
      │
    false
      ▼
overlap on that staff member, excluding this booking?  ──yes──→  409 SLOT_CONFLICT
      │
      no
      ▼
    write
```

Check and write are one `prisma.$transaction`, as on the client path.

**An override, if it is ever wanted, must be explicit** — a `force` flag on the request, audited
as such. It is not the default and it does not exist yet. → [[Backlog]] FEAT-32

This generalises beyond this endpoint: **an internal write to a business's data is held to that
business's configuration.** Internal roles are broader in *reach* — they can touch any tenant —
not in *licence* to ignore what a tenant has configured. Where a future internal endpoint needs
to override a business setting, that override is a named, audited parameter, never a silent
consequence of the caller's role.

## Consequences

**Positive**

- The `allowDoubleBooking` table in [[Manual-Booking-and-Rescheduling]] is true for every
  reschedule path, so the documented rule and the code agree.
- A business's capacity policy cannot be broken from outside without a record.
- The internal endpoint became atomic on the way, closing a concurrency hole the client path had
  already closed.

**Negative**

- A support agent can now be *refused*. Resolving a genuine double-booking need takes a
  conversation with the business (which can set the flag) rather than a click — and the only
  way through today is for the business to change its own setting.
- One more query on a moved window, and a transaction where there was none. Immaterial at this
  volume.

**Neutral**

- Pure field edits — name, phone, notes — are still unchecked on both paths, so a booking that
  already overlaps stays editable. The check keys on the window having moved, not on the request
  having touched `date` or `time`.
- Cancellation is unaffected: a cancelled slot occupies nothing.

## Alternatives considered

1. **Leave the endpoint exempt and document the exemption.** Cheapest, and it would have made the
   vault honest. Rejected: it writes down a rule nobody chose, reached by the accident of one
   handler never having had the check written. It also leaves the damage silent — the business
   gets no signal that its policy was overridden.
2. **Exempt internal roles, but notify the business.** Keeps the support agent unblocked and
   removes the silence. Rejected as the *default*: it inverts who is in charge of a business's
   capacity, and an after-the-fact notification does not help the staff member with two customers
   in front of them. This is the shape an explicit `force` would take, with an audit row — which
   is FEAT-32, not today's behaviour.
3. **Honour the flag, and give internal callers a `force` escape hatch now.** Correct eventually,
   but no caller asks for it: the internal edit modal sends a date and a time, nothing more. Built
   on speculation it would be an untested branch guarding an unexercised path.
4. **Check the overlap but only warn — 200 with a warning body.** Rejected: the client path
   returns 409 for the same condition, and two endpoints disagreeing about what an overlap *means*
   is how DISC-18 happened in the first place.

## Related

[[Manual-Booking-and-Rescheduling]] · [[Roles-and-Permissions]] · [[Multi-Tenancy]] ·
[[ADR-0001-Slot-Fit-Check]] · [[2026-10-27-internal-reschedule-conflict-check]] · [[Backlog]]
