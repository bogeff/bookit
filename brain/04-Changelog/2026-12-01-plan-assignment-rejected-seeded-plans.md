---
title: Plan assignment stops rejecting every plan the seed creates
type: change
status: active
created: 2026-12-01
updated: 2026-12-01
change_type: fix
scope: api
commit: "—"
tags: [subscriptions, validation, api, seed]
source:
  - apps/api/src/routes/internal.routes.ts
  - apps/api/src/routes/client.routes.ts
  - apps/api/src/integration/subscription-plan-assignment.integration.test.ts
  - packages/db/prisma/seed.ts
related:
  - "[[Subscriptions-and-Payouts]]"
  - "[[API-Surface]]"
  - "[[Backlog]]"
---

# Plan assignment stops rejecting every plan the seed creates

**Type:** fix · **Scope:** api · **Commit:** `—` · **Date:** 2026-12-01

## What changed

`PUT /internal/registrations/:id/subscription` and `PUT /client/subscription` now validate
`subscriptionModelId` as `z.string().min(1).max(64)` instead of `z.string().uuid()`. Nothing else
about either handler moved — both still `findUnique` the plan and answer 404 `Plan not found`
when it does not exist.

## Why

Reported as: *as a super admin, when I open a business I am unable to select a plan, it says
invalid request body.*

The seed creates its three plans with ids written by hand:

```ts
const SUB_BASIC_ID      = "p1000000-0000-4000-8000-000000000001";
const SUB_PRO_ID        = "p2000000-0000-4000-8000-000000000002";
const SUB_ENTERPRISE_ID = "p3000000-0000-4000-8000-000000000003";
```

They have the 8-4-4-4-12 **shape** of a UUID, which is why they have read as UUIDs for eight
months — but `p` is not a hex digit, so none of them is one. Verified against the installed zod
(3.25.76) rather than assumed: `z.string().uuid().safeParse("p1000000-…")` is `false`, and the
same string with `a` in front parses fine.

So the only three plans a seeded database holds were refused by the schema **before the handler
ran**, and both plan-assignment endpoints answered 400 `VALIDATION_ERROR` / "Invalid request
body" for every button in the picker. Operator and business owner alike: the internal path is
`EditBusinessForm.tsx:212` and the client path is the billing page's `doChangePlan`, and both post
the id straight from `GET /public/subscription-models`, so both were posting an id the API had
just served and would not accept.

## Why loosen the check rather than fix the ids

Three reasons, in order of weight.

1. **The check bought nothing.** Existence is the property that matters, and the handler already
   establishes it properly with a `findUnique` and a 404. A `uuid()` guard in front of that only
   decides *which* error an unknown id gets, and it was deciding wrongly.
2. **The codebase already disagreed with itself.** The three sibling endpoints that take this
   same identifier — `PUT /config/subscription-models/:id`, `DELETE`, and the `reorder` body —
   take it as `z.string().min(1)` or a bare path param. The two assignment endpoints were the
   outliers, which is why plan *editing* worked while plan *assignment* did not.
3. **A code change cannot fix rows that already exist.** The ids are live primary keys with
   `Subscription.subscriptionModelId` pointing at them. Editing the seed would leave every
   already-seeded database — production included — exactly as broken, and re-running a seed with
   new ids would upsert *three more* plans beside the old ones rather than replace them.

The seeded ids are still wrong against the project's own "all primary keys are UUIDs" invariant,
and that is now **DISC-28** rather than something quietly papered over here: the column is
`String @id @default(uuid())`, so every plan created through the admin UI since has a real UUID
and only the seeded three do not. The data cleanup needs a reachable database and a decision
about the foreign keys, which is a separate piece of work.

`max(64)` is new and deliberate: `min(1)` alone would let an unbounded string reach an indexed
Prisma lookup.

## Files touched

- `apps/api/src/routes/internal.routes.ts` — `changeSubscriptionSchema`, plus a comment recording
  the trap so the next person does not "tidy" it back to `.uuid()`
- `apps/api/src/routes/client.routes.ts` — `clientChangePlanSchema`, same change, shorter comment
- `apps/api/src/integration/subscription-plan-assignment.integration.test.ts` — new, 6 tests

## Tests

Six HTTP integration tests through `createApp()` on an ephemeral port, in the shape of
`internal-appointments.integration.test.ts` — only Prisma and the SMS transport are mocked. They
cover both endpoints: the seeded-shaped id is accepted and reaches Prisma unchanged, an unknown
plan still 404s, and a missing, empty or over-length id is still refused without a database call.

The literal `p1000000-0000-4000-8000-000000000001` is in the test file on purpose, with a comment
saying not to tidy it into a valid UUID — the shape *is* the regression.

**Mutation-checked.** Putting `.uuid()` back fails 4 of the 6; the two that survive are the
"rejects an empty id" cases, which hold under either schema.

Suite green at **72 files / 1,458 tests** — utils 235, api 695, web 419, ui 84, config 25. Those
totals are not a clean baseline for *this* change: the working copy is shared with a concurrent
session (R6) and carries its uncommitted dental-module work, which is most of the gap from the
654 `@bookit/api` was last recorded at. The delta attributable here is **+6 api**. A first run
had `@bookit/ui` fail with `[vitest-pool]: Timeout waiting for worker to respond` on two files
that never started — worker-startup flake under parallel load while a dev server was up, in the
family of IMP-27, not a real failure; `--concurrency=1` passes all five packages.

## Impact

Internal operators can assign and change a business's plan again, and business owners can change
their own, on any database seeded from `packages/db/prisma/seed.ts`. No migration. No API shape
change — the same requests that worked before still work, and a bad id still 404s.

Not verified against a live database: there is no local Postgres (DISC-27) and production's
allowance only reset today, so the proof here is the HTTP tests plus the zod check above, not a
click-through.

## Docs updated

- [[Subscriptions-and-Payouts]] — new "The plan id is not a UUID" note under *Subscriptions*
- [[Backlog]] — FIX-40 struck; **DISC-28** opened for the seeded ids and the data cleanup
