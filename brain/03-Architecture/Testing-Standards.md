---
title: Testing Standards
type: architecture
status: active
created: 2026-07-27
updated: 2026-10-28
tags: [convention, api, utils, ui, ci]
source:
  - apps/api/vitest.config.ts
  - packages/utils/vitest.config.ts
  - apps/web/vitest.config.ts
  - packages/ui/vitest.config.ts
  - .github/workflows/ci.yml
related:
  - "[[Monorepo-Layout]]"
  - "[[System-Architecture]]"
---

# Testing Standards

> Vitest everywhere, tests co-located with source, 80% coverage enforced, and a `pre-push` hook
> that will not let a failing suite reach the remote.

## Rules

1. **Tests live next to the source file** they test.
   `booking.service.ts` → `booking.service.test.ts`
2. **Import from `vitest` explicitly** — `globals: false` in every config, so there are no
   ambient `describe`/`it`.
3. **80% coverage gate** on lines and branches. The build fails below it.
4. **Never skip the `pre-push` hook.** A failing test is a bug to fix, not a gate to bypass.
5. **`.test.ts` for Node, `.test.tsx` for React.**

## What must be tested

| Location | Requirement |
|---|---|
| `apps/api/src/services/` | Unit tests with a mocked Prisma client |
| `apps/api/src/middleware/` | Unit tests |
| `apps/api/src/lib/` | Unit tests |
| `packages/utils/src/` | Unit tests — pure functions, no mocking needed |
| `packages/ui/src/` | Component tests with `@testing-library/react` |

## Mocking Prisma

The established pattern uses `vi.hoisted()` so the mock exists before the module graph loads:

```ts
const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.$transaction = vi.fn((fn: any) => fn(self));
  self.booking = { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() };
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));   // prevent a real PrismaClient
```

Two details that matter:

- **`$transaction` passes the mock itself** as the transaction client, so code written as
  `tx.booking.findFirst(...)` hits the same spies as `prisma.booking.findFirst(...)`.
- **Mocking `@bookit/db`** stops Prisma from instantiating a real client and attempting a
  connection.

External services get mocked too:

```ts
vi.mock("../services/notification.service", () => ({
  sendSms: vi.fn().mockResolvedValue(undefined),
}));
```

Use `vi.clearAllMocks()` in `beforeEach` to reset call counts.

## Coverage configuration

### API (`apps/api/vitest.config.ts`)

```ts
include: ["src/**/*.ts"],
exclude: [
  "src/**/*.test.ts",
  "src/index.ts",       // process boot, signal handlers
  "src/app.ts",         // Express wire-up
  "src/routes/**",      // pending route → service extraction
  "src/lib/prisma.ts",  // 1-line re-export (mocking seam)
],
thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 }
```

**Why routes are excluded.** The threshold gate covers services, middleware, and lib — where the
business logic lives. Route files are being extracted into services file-by-file
(`auth.routes.ts` → `auth.service.ts` already done); what remains in a route after extraction is
HTTP plumbing, which needs integration tests rather than unit tests. Routes are still *measured*,
just not gated.

The config injects test env vars (`DATABASE_URL`, `JWT_SECRET`, `NODE_ENV=test`) and sets a
30-second `testTimeout`.

### Utils (`packages/utils/vitest.config.ts`)

```ts
env: { TZ: "UTC" },
thresholds: { lines: 80, branches: 80 }
```

**`TZ: "UTC"` is essential.** The date helpers convert between MK local and UTC; pinning the test
process to UTC makes results deterministic regardless of the developer's machine.
→ [[Timezone-and-Localization]]

### jsdom packages — web and ui (`apps/web`, `packages/ui`)

```ts
environment: "jsdom",
pool: "threads",
maxWorkers: 2,
testTimeout: 20000,
```

**Why not the defaults.** The pre-push hook runs every package's tests *and* `next build` at
the same time. Vitest 4.1 gives each worker a **hard-coded 60 s** to spawn and finish setting up
its environment (`START_TIMEOUT` in vitest's pool runner — no config option raises it). With the
default `forks` pool and 3 workers per package on a 4-core box, jsdom setup under that load blew
the 60 s and the run died with `[vitest-pool]: Failed to start forks worker` (IMP-27). Threads
skip spawning a process per file, and 2 workers keep the jsdom setups from starving each other.
The 20 s `testTimeout` covers individual tests that run slow under the same load (the
2026-10-16 failure). → [[2026-10-20-jsdom-tests-load-flake]]

> ⚠️ **This section described a state `dev` did not have, from 2026-10-20 to 2026-10-28.** The
> commit carrying these nine lines was never merged, so the pool settings above were aspirational
> for eight days and the flake they prevent stayed live — it blocked a push on 2026-10-28, which
> is how it was found. Verify a config claim against the branch, not against the note.
> → [[2026-10-28-imp-27-never-reached-dev]]

Keep both configs in step. If a jsdom suite flakes again under the hook, lower `maxWorkers`
before reaching for `singleFork` or `--no-verify` (see *Practical notes*).

## Running tests

```bash
pnpm turbo run test
```

```bash
pnpm --filter @bookit/api test
```

```bash
pnpm --filter @bookit/utils exec vitest
```

## Integration tests

`apps/api/src/integration/security.integration.test.ts` drives the real Express app over HTTP,
covering cross-tenant access, role escalation, and rate limiting — the things unit tests with a
mocked Prisma cannot prove. → [[Security-Controls]]

`RATE_LIMIT_DISABLED=true` turns off limiters for tests that must issue many requests.

## CI

`.github/workflows/ci.yml`, on every push to `main` and `dev`, all PRs, and manual dispatch:

1. Install dependencies
2. Generate the Prisma client
3. Run all tests
4. Build all apps — **only if tests pass**
5. Deploy — **dev on every push to `dev`; production only on a manual dispatch from `main` (confirm = `production`); either only if 1–4 pass in the same run**

Deploys are gated by `needs: [test, build]` on every `deploy-*` job, with Git
auto-deploy disabled on both platforms. Branch protection is **not** the mechanism — GitHub does
not enforce rulesets on a private repo under a personal Free plan. → [[Deployment-Pipeline]],
[[ADR-0004-CI-Gated-Deploys]]

## The pre-push hook

`.husky/pre-push` runs `pnpm turbo run db:generate`, then `pnpm turbo run test build`. A failure
blocks the push. `build` is gated because the test suite does not catch bundler failures.

`lint` is **not gated yet**, but it is close. Status per package as of 2026-10-20:

| Package | `pnpm lint` | |
|---|---|---|
| `@bookit/types`, `@bookit/config`, `@bookit/db`, `@bookit/utils` | ✅ clean | |
| `@bookit/ui` | ✅ clean | was 16 errors — the package inherited `lib: ["ES2022"]` and never added `DOM` (FIX-14, fixed) |
| `@bookit/api` | ❌ **2 errors** | was 21. Both remaining are `customSlots` on a `Json?` column → [[Backlog]] FIX-21, which cannot be resolved without writing to a database that is not production |
| `@bookit/web` | ❌ no ESLint config | `next lint` opens an interactive setup prompt → [[Backlog]] IMP-26 |

Clear FIX-21 and IMP-26, then add `lint` to `.husky/pre-push` and `ci.yml` **together**.

> If the hook is slow or failing, fix the tests. Do not bypass it — the hook is the last gate
> before code reaches a shared branch.

## Practical notes

- **Low-RAM machines**: the test infra was tuned for a constrained VM (commits `656ad03`,
  `85fcf8c`). `singleFork` was tried and reverted — it broke the Next.js build. Keep that in mind
  before reaching for it again.
- **Web coverage scope is an explicit allow-list** in `apps/web/vitest.config.ts`. The 80% gate
  applies only to the files named there: `OnboardingDrawer`, `HoverTooltip`, `LoginModal`,
  `ThemeToggle`, `ThemeContext`, `lib/theme`, `lib/notification-i18n`. Some pages are left out
  deliberately (`f55e988`) where the value of the test did not justify the mocking burden. A new
  web component is **not** under the gate until it is added to that list.

## Related

[[Monorepo-Layout]] · [[System-Architecture]] · [[Security-Controls]] · [[Timezone-and-Localization]]
