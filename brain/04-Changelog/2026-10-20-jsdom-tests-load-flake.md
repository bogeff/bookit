---
title: Stop jsdom test suites flaking under the pre-push hook
type: change
status: active
created: 2026-10-20
updated: 2026-10-20
change_type: fix
scope: ci
commit: 46a95fe
tags: [testing, ci, vitest, pre-push]
source:
  - apps/web/vitest.config.ts
  - packages/ui/vitest.config.ts
related:
  - "[[Testing-Standards]]"
  - "[[Deployment-Pipeline]]"
  - "[[Backlog]]"
---

# Stop jsdom test suites flaking under the pre-push hook

**Type:** fix · **Scope:** ci · **Commit:** `46a95fe` (local, not pushed) · **Date:** 2026-10-20

## What changed
`apps/web` and `packages/ui` — the two jsdom suites — now run with `pool: "threads"`,
`maxWorkers: 2` and `testTimeout: 20000`, instead of vitest's defaults (forks, one worker per
core minus one, 5 s timeout). Resolves IMP-27.

## Why
The blocking pre-push hook runs `pnpm turbo run test build`, so all four test suites and
`next build` compete for a 4-core machine. Vitest 4.1 gives a worker a **hard-coded 60 s**
(`START_TIMEOUT`, not configurable) to spawn and set up its environment. jsdom setup under that
load overran it: `[vitest-pool]: Failed to start forks worker` for 3 web files on 2026-10-20,
and a web test timeout on 2026-10-16. The first reproduction in this fix hit **`@bookit/ui`**
the same way, so the problem is jsdom-under-load, not web alone.

Because the timeout cannot be raised, the fix reduces contention: threads avoid a process spawn
per test file, and 2 workers keep jsdom setups from starving each other. The longer per-test
timeout covers the 2026-10-16 form of the failure.

Alternatives not taken: `--concurrency=2` on the hook (also passed on 2026-10-16, but slows every
package and every push); `singleFork` (tried before and reverted — broke the Next.js build, see
[[Testing-Standards]]); `isolate: false` (faster, but lets `vi.mock` state leak between files).

## Verification
- Before: `pnpm turbo run test build --force` failed on the first try (`@bookit/ui#test`,
  3 × `Failed to start forks worker`).
- After: three consecutive `pnpm turbo run test build --force` runs, all 7 tasks green, no
  pool errors or timeouts in the logs. Wall time 6m09s / 4m24s / 4m06s; inside those runs web
  tests took 110–171 s and ui 88–124 s — slow, but well inside every limit now.
- Web alone on the same machine: old config 70 s, new config 75 s (the 36 s in IMP-27 was
  measured on a quieter machine) — the solo cost is small.

## Files touched
- `apps/web/vitest.config.ts`
- `packages/ui/vitest.config.ts`

## Follow-ups
None. If a jsdom suite flakes again under the hook, lower `maxWorkers` to 1 before anything else.
