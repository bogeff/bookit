---
title: /health reports the database, and /health/ready can fail
type: change
status: active
created: 2026-11-27
updated: 2026-11-27
change_type: feature
scope: api
commit: —
tags: [api, observability, health, neon, incident, monitoring]
source:
  - apps/api/src/app.ts
  - apps/api/src/index.ts
  - apps/api/src/lib/db-health.ts
  - apps/api/src/lib/db-probe.ts
related:
  - "[[2026-11-27-single-production-environment]]"
  - "[[ADR-0010-Single-Production-Environment]]"
  - "[[API-Surface]]"
  - "[[Deployment-Pipeline]]"
  - "[[Backlog]]"
---

# /health reports the database, and /health/ready can fail

**Type:** feature · **Scope:** api · **Commit:** `—` · **Date:** 2026-11-27

Follows [[2026-11-27-single-production-environment]]. Addresses the code half of **IMP-39**.

## Why

The production database was unreachable for **ten days** and nothing said so. `/health` returned
`{"status":"ok"}` throughout, because it never queried anything — and Railway's healthcheck uses
that same path, so the container reported healthy while every database-backed endpoint returned
500. The one thing anyone watched was the one thing that could not fail.

## The constraint that shaped the fix

The obvious change — have `/health` query the database — is the wrong one here, and would have
caused the outage it reports. Neon suspends an idle compute after five minutes; Railway hits the
healthcheck every few seconds. A query on that path would hold the compute awake permanently,
which is exactly how the allowance was exhausted in the first place (IMP-37).

So the two questions are split, which is what they always were:

| | Question | Queries? | Status code |
|---|---|---|---|
| `GET /health` | Is the process alive? | **No** | always 200 while up |
| `GET /health/ready` | Can it serve real traffic? | One `SELECT 1`, cached 60 s | **503** when the database is unreachable |

## How `/health` knows without asking

Observations come from work the process was doing anyway:

- **Boot** — `prisma.$connect()` in `index.ts` records a success or a failure, so an API that
  starts during an outage says so immediately, with no traffic at all.
- **Real requests** — the global error handler in `app.ts` records any failure that
  `isDatabaseError()` recognises. Every request that fails because the database is unreachable
  already passes through there, which makes it the one place that learns about an outage for free.

`isDatabaseError()` is deliberately narrow: `PrismaClientInitializationError`,
`PrismaClientRustPanicError`, the P1xxx connection codes, any P5xxx, socket-level codes, and a
short list of messages including Neon's *"exceeded the quota"*. A unique-constraint violation
(P2002) or a missing row (P2025) means the database **answered**, so neither counts — a health
signal that fires on ordinary validation errors is one nobody will trust.

`GET /health` now returns:

```json
{
  "status": "ok",
  "ts": "2026-11-27T20:45:00.000Z",
  "database": {
    "state": "failing",
    "lastOkAt": null,
    "lastErrorAt": "2026-11-27T20:44:12.000Z",
    "lastErrorCode": "PrismaClientInitializationError",
    "errorsRecent": 7,
    "windowMinutes": 15
  }
}
```

`state` is `ok`, `failing` or `unknown` — `unknown` meaning nothing has been observed yet, which
is the honest answer for a process that has had no traffic. `failing` means a reachability error
is the most recent thing the process saw; a later success flips it back to `ok`.

**`status` stays `"ok"` and the code stays 200 even when `state` is `failing`.** That is on
purpose: Railway's healthcheck keeps the previous container serving when this path fails, so
making it fail during a quota outage would mean a deploy could never go live and the service
would restart in a loop. Liveness is still liveness.

## `/health/ready`

One `SELECT 1` behind a 60-second cache and an 8-second timeout — long enough for a Neon cold
start, short enough not to hang a monitor. 503 + `{"status":"degraded"}` when it fails, with the
driver's own message in `database.probe.error` (the November outage's read *"exceeded the quota"*,
which is the single most useful string in the whole incident).

The cache caps accidental damage; it does not remove it. **On the free plan, do not poll this
faster than hourly** — every probe is a wake-up. Do not point Railway's healthcheck at it.

## Verification

`pnpm turbo run test build` — **7/7 tasks, 65 files, 1,288 tests passing** (`@bookit/api` 592, up
from 546; `@bookit/utils` 201, `@bookit/ui` 84, `@bookit/web` 411).

46 new tests. The one that matters most drives the real Express app over HTTP, makes a
database-backed route fail the way it failed in production, and then asserts that `/health`
reports `state: "failing"` **and** that `$queryRaw` was never called — the fix and the constraint
in one assertion. The others cover the error classifier in both directions, the recency window,
the 100-failure cap, the probe's cache (success and failure), and the timeout.

**Not verified against a real database.** Production answers HTTP 402 until the 2026-12-01 reset
and there is no local Postgres on this machine, so every test above uses a mocked Prisma client.
What that leaves unproven is narrow but real: that a genuine Neon quota error arrives shaped the
way `isDatabaseError()` expects. The message match (*"exceeded the quota"*) is taken from the
actual error this session saw from `prisma migrate status`, and `PrismaClientInitializationError`
covers the connect path, so both plausible shapes are handled — but the first real outage after
this is the test.

## Still to do

The code half only. **Nothing is watching these endpoints yet** — an uptime check has to be
pointed at `/health/ready` (hourly, while Neon is on the free plan) and wired to alert the owner.
IMP-39 stays open for that.

## Related

[[2026-11-27-single-production-environment]] · [[API-Surface]] · [[Deployment-Pipeline]] ·
[[Backlog]]
