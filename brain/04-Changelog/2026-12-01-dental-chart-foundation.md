---
title: The dental chart's data foundation and its history fold
type: change
status: active
created: 2026-12-01
updated: 2026-12-01
change_type: feature
scope: db
commit: ddfd722
tags: [dental, odontogram, customers, patients, modules, schema]
source:
  - packages/db/prisma/schema.prisma
  - packages/db/prisma/migrations/20261201000000_add_modules_customers_patients_tooth_events/migration.sql
  - packages/utils/src/tooth.ts
  - packages/utils/src/tooth.test.ts
related:
  - "[[Dental-Chart-Specification]]"
  - "[[ADR-0013-Modules-Are-The-Unit-Of-Sale]]"
  - "[[Customer-Entity-Design]]"
  - "[[ADR-0011-Erasure-Is-Anonymisation-In-Place]]"
  - "[[Backlog]]"
---

# The dental chart's data foundation and its history fold

**FEAT-34, FEAT-41, FEAT-43** — the schema half of each, plus the fold. Commit `ddfd722` on `dev`.

The first code written for the dental module, and deliberately the least
visible part of it: there is no API and no UI yet. What landed is the thing
everything else needs to be correct about.

## What changed

**Schema** — four new models, one new column, two new enums, migration
`20261201000000`:

| Model | Note |
|---|---|
| `BusinessModule` | The per-business grant only. The module *catalogue* stays in code (`packages/config`) because a module's key, the feature keys it grants and the tables it owns are referenced from source → [[ADR-0013-Modules-Are-The-Unit-Of-Sale]]. Reservations is the base and is never stored here. A revoked module is `disabledAt`, never deleted |
| `Customer` | `@@unique([businessId, phone])` on the normalised E.164 phone; `erasedAt` and a nullable `notes` for [[ADR-0011-Erasure-Is-Anonymisation-In-Place]] |
| `Patient` | `dateOfBirth` (the chart header shows age) and `isSelf`. **No cascade from `Customer`** — a customer with clinical records must not be hard-deletable, for the same reason bookings do not cascade |
| `ToothEvent` | Append-only, with the two axes and the two dates below |
| `bookings.customer_id` | Nullable; FEAT-36 backfills it. The two snapshot columns stay as the historical record, on the `serviceSnapshot` principle |

**Logic** — `packages/utils/src/tooth.ts`, pure and dependency-free: FDI/ISO
3950 codes for both dentitions (52 teeth), dentist's-view arch order, surface
formatting, `foldTooth()` and `chartAsOf()`.

## The two decisions the model encodes

**Two axes, not one.** `eventType` is *what* (caries, filling, root canal,
crown, implant, extraction…); `state` is *whose and how firm* (`finding`,
`planned`, `done_here`, `pre_existing`, `resolved`). A filling can be inherited
or ours; caries is a finding until it is resolved. One enum could not express
that without a combinatorial mess — and **`done_here` vs `pre_existing` is the
field that separates what the practice did from what it inherited**, which
carries the liability, billing and patient conversations and cannot be
reconstructed later from a mutable chart.

**Two dates, both real.** `performedAt` is clinical, `recordedAt` is when it was
entered. Work done last Tuesday and typed today is ordinary, and conflating them
misreports the clinical timeline *and* the audit trail. The distinction is what
makes time-travel mean *"what did we know on that day"* rather than *"what had
happened by then"* — `chartAsOf` cuts on `recordedAt`, and a test pins that a
back-dated crown does not appear on a chart for the day before it was entered.

## Why the state is folded and never stored

A tooth's state is computed from its events every time. That is more work per
read and it buys three things:

1. **Time-travel at no extra cost.** "How did this chart look on 14 September?"
   is the same fold with a cut-off. A mutable current-state table cannot answer
   it at any price, and it is a question a clinical record has to answer.
2. **Two writers cannot disagree** with a derived value.
3. **Corrections supersede rather than edit** — the record of a mistake is part
   of a clinical record. A superseded event is excluded from the fold but stays
   in the log.

Presence is the clearest case: whether a tooth is *there* depends on the latest
absence event versus the latest implant, **by clinical date**. An implant after
an extraction restores it; a later extraction (a failed implant removed) takes
it away again. A stored boolean would get that wrong the first time events
arrived out of order — and a merely *planned* extraction must not make a tooth
vanish, which is pinned by its own test.

## Tests

34 new in `tooth.test.ts`; `@bookit/utils` 201 → **235**, 4/4 turbo tasks, no new
type errors (api stays at its 17-error baseline, none in the new files). The
arch-order assertions are spelled out tooth by tooth on purpose: a mirrored
chart is invisible until somebody treats the wrong tooth.

## Two bugs the tests caught in my own code

**`formatSurfaces` rendered `"DO"` where it should render `"OD"`.** I had ordered
the canonical surfaces `M, D, B, L, O, I` and sorted by that index. Dental
notation runs **mesial → occlusal → distal**, which is exactly why `MOD` is the
standard abbreviation for a mesio-occluso-distal restoration. Fixed to
`M, O, D, B, L, I`. Sorting any other way produces an abbreviation a dentist
reads as a *different restoration*.

**I asserted `"32"` was invalid FDI. It is valid** — and it is the best possible
illustration of why schemes must not be mixed: `32` is the lower-left second
incisor in FDI and the lower-right third molar in US Universal. Two different
teeth, same string, and **no validator can catch it**. The test now pins it as
the trap rather than as a rejection, with the conclusion that the only defence
is never accepting Universal input at all.

## Risk, and what is not done

**The migration is hand-written and unverified → FIX-39, P1.** No Postgres was
reachable (`localhost:5432` refused; production was still on its Neon quota
outage) and no Docker was available for a shadow database, so `prisma migrate
dev` could not generate it and `prisma migrate diff` could not check it. The
schema validates and the client generates — it is the **SQL** that is unchecked,
and the nine foreign-key `ON DELETE` rules are the likeliest drift. The blast
radius is bounded: `railway.toml`'s healthcheck keeps the previous container
serving until `/health` returns 200 (DISC-25), so a failed boot migration is a
failed deploy rather than an outage. That is the only reason committing it was
acceptable.

**Also not done:** the module registry and the `requireModule` guard (FEAT-64 —
and per ADR-0013 that is the next thing, not a module), the write path and API
for tooth events, the chart UI (FEAT-42), the customer backfill (FEAT-36), and
medical flags (FEAT-44). Nothing reads these tables yet, which is what makes an
unapplied migration harmless for now.

**One drift risk worth naming:** `tooth.ts` restates the `ToothEventType` and
`ToothEventState` unions, because `packages/utils` is pure and must not depend on
`@bookit/db`. **They have to move together**, and nothing enforces it.

## Related

[[Dental-Chart-Specification]] · [[ADR-0013-Modules-Are-The-Unit-Of-Sale]] ·
[[Customer-Entity-Design]] · [[ADR-0011-Erasure-Is-Anonymisation-In-Place]] ·
[[Data-Model]] · [[Changelog-Index]] · [[Backlog]]
