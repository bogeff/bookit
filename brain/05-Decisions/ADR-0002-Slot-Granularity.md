---
title: ADR-0002 — Slot granularity is the shortest active service
type: decision
status: active
decision_status: accepted
decided_on: 2026-06-07
created: 2026-07-27
updated: 2026-07-27
tags: [adr, booking, availability]
source:
  - apps/api/src/services/availability.service.ts
  - packages/utils/src/slots.ts
related:
  - "[[Availability-Engine]]"
  - "[[ADR-0001-Slot-Fit-Check]]"
---

# ADR-0002 — Slot granularity is the shortest active service

**Status:** accepted · **Decided:** 2026-06-07

## Context

[[ADR-0001-Slot-Fit-Check]] made long services correctly refuse to overflow. That fix exposed a
second problem: **which start times do we even offer?**

Three candidate rules for the grid step:

1. **A fixed default** (e.g. 30 min) — simple, but wrong for a business selling 15-minute
   services and wrong again for one selling 90-minute ones.
2. **The chosen service's duration** — intuitive, but it hides valid placements. With a 45-minute
   gap and a 30-minute service, stepping by 30 from the open time offers 10:00 but never 10:15,
   even though 10:15–10:45 is perfectly bookable.
3. **The business's shortest active service.**

Option 2 combined with the fit-check would leave real availability invisible: the business sees a
gap on their calendar, the customer sees nothing bookable.

## Decision

**The candidate grid steps by the duration of the business's shortest active service.**

```ts
const activeServices = await prisma.service.findMany({
  where: { businessId, isActive: true, durationMinutes: { gt: 0 } },
  select: { durationMinutes: true },
});
const slotIntervalMinutes = activeServices.length > 0
  ? Math.min(...activeServices.map((s) => s.durationMinutes))
  : service.durationMinutes;
```

Two qualifications:

- **Services with `durationMinutes = 0`** (custom-slot services) are excluded — they would
  otherwise make the granularity zero and break the loop.
- **Fallback**: if no service qualifies, the chosen service's own duration is used.

The grid is anchored at the business's open time for that day and steps by this interval.

## Consequences

**Positive**
- Every valid placement is surfaced. A 30-minute service in a 45-minute gap correctly offers both
  10:00 and 10:15 when the business also sells a 15-minute service.
- Granularity adapts per business without configuration — it emerges from the service catalogue.
- Slot starts align to a single grid for all services, so the picker looks consistent whichever
  service the customer chose.

**Negative**
- **Adding a short service changes the grid for every other service.** A salon that introduces a
  15-minute fringe trim suddenly shows 15-minute-spaced start times for its 2-hour colour
  treatment. Surprising if you do not know the rule — hence this ADR.
- More candidate positions means more work per availability request (still trivial at current
  scale: minutes-in-a-day ÷ interval, times staff count).

**Neutral**
- The rule is invisible to the customer, who just sees more bookable times.

## Interaction with the fit-check

The two decisions are complementary and must be read together:

- **ADR-0002** decides *where we look* (the candidate positions).
- **ADR-0001** decides *whether a candidate is bookable* (does the service fit?).

A fine grid without the fit-check would offer overlapping slots. The fit-check without a fine
grid would hide valid ones. Together they surface exactly the bookable set.

## Alternatives considered

**Per-business configurable granularity.** Rejected as premature — it adds a setting most owners
would not understand, when the catalogue already implies the right answer. Reconsider if a
business asks for coarser slots to reduce fragmentation.

**Fixed 15-minute grid for everyone.** Rejected — wrong for businesses whose shortest service is
an hour; produces four times the candidates for no gain.

## Related

[[Availability-Engine]] · [[ADR-0001-Slot-Fit-Check]] · [[Services-and-Staff]]
