# Calendra — Developer Reference

---

## 📚 Documentation: the Calendra Vault (READ FIRST)

The full documentation for this project lives in an **Obsidian vault**, not in this file.
This file is the quick developer reference; the vault holds the reasoning, the business rules,
and the complete history of every change.

**Vault location:** `C:\Users\WFH VM\Desktop\Calendra_brain`

### Start of every session
1. Read `Calendra_brain/CLAUDE.md` — vault rules, product invariants, active priorities.
2. Read `Calendra_brain/Overview.md` — the master hub.
3. Read the relevant note in `Calendra_brain/02-Domains/` before touching that area of the code.

### Vault structure
```
Calendra_brain/
├── CLAUDE.md          Orientation + rules for working in the vault
├── Overview.md        Master hub — every pillar links from here
├── 00-Meta/           Frontmatter template, conventions, change-logging protocol
├── 01-Inbox/          Unsorted capture (never a source of truth)
├── 02-Domains/        BUSINESS LOGIC — booking, availability, penalties, auth, payments…
├── 03-Architecture/   System design, data model, API surface, security, testing
├── 04-Changelog/      One note per change, newest first
├── 05-Decisions/      ADRs — decisions with lasting consequences
├── 06-Resources/      Glossary, environment variables
├── 07-Backlog/        Pending work — features, improvements, discrepancies, fixes
└── 99-Archive/        Superseded notes (never cited as current)
```

### 📋 The backlog

`Calendra_brain/07-Backlog/Backlog.md` catalogues all known pending work in four categories —
🚀 new features, 🔧 improvements, ⚠️ discrepancies, 🐛 fixes — each with an ID, the code path,
a priority, and a status.

**Check it before starting work on an area** — the issue you are about to hit may already be
written up. **Add to it when you find something out of scope** rather than fixing silently or
letting it drop.

### 🔴 Mandatory: the change workflow

> **No change ships undocumented.** Features, improvements, and fixes all follow the same loop.
> Full lifecycle and rationale: `Calendra_brain/00-Meta/Development-Workflow.md`.

#### BEFORE you write code

1. **Check `07-Backlog/Backlog.md`** for the area you are touching. The issue may already be
   catalogued with a code path and a priority — or already built. *(A request once came in to
   build a config card that already existed, fully, in three languages. Checking caught it.)*
2. **Read the relevant `02-Domains/` note** so you do not re-derive business rules from source.
3. If the work is genuinely new, **add a backlog row for it first**, so there is an item to strike.

#### WHILE you work

4. **Found something broken but out of scope? Add a backlog row — do not fix it.** Scope creep is
   how a one-line fix becomes an un-reviewable diff.

#### AFTER the change works — Definition of Done

A change is **not done** until all of these are true:

- [ ] Tests pass; tests added or updated for the changed behaviour
- [ ] **Domain / architecture note updated**, `updated:` date bumped — and the item removed from
      that note's `## Gaps` if the change closed it
- [ ] **Changelog written** at the right tier (below) and a row added to `Changelog-Index.md`
- [ ] **Backlog reconciled** — shipped rows struck and linked, new findings added
- [ ] **ADR written** in `05-Decisions/` if the change encodes a decision with trade-offs
- [ ] **Nothing left contradictory** — if the change makes an existing note wrong, fix that note
      in the same session

#### Changelog tiers

| Tier | When | Write |
|---|---|---|
| **Full note** | New feature, behaviour change, security fix, refactor, migration | `04-Changelog/YYYY-MM-DD-slug.md` + index row |
| **Index row only** | Typo, copy tweak, styling nudge, dep bump, formatting | One row in `Changelog-Index.md` |

**The test:** *would someone debugging this in six months want to know why?*
Yes → full note. No → row. Both tiers satisfy "every change is documented".

#### If you changed a value, grep the vault

Notes quote real constants — rate limits, TTLs, cancellation windows, coverage thresholds. Change
one in code and search `Calendra_brain/` for the old value. A stale number in a note is a live trap.

#### Enforcement

`.husky/pre-push` runs two checks:
- **Tests — blocking.** A failure stops the push. Never skip it.
- **Documentation — warning only.** If no changelog note is dated today it prints a reminder and
  lets the push through. It is a nudge, not a gate; the vault lives outside the repo so git
  cannot verify it properly.

### Key rules when writing to the vault
- **Verify before you write** — never document behaviour you have not read in the source.
- **Link, don't duplicate** — a fact lives in one note; everywhere else uses `[[Note-Name]]`.
- **Code is the final authority** — where the vault and the code disagree, fix the note and log it.
- **Never delete, archive** — superseded notes move to `99-Archive/` with a `superseded_by:` link.

### Quick links to business logic
| Topic | Note |
|---|---|
| Slot generation, fit-check, granularity | `02-Domains/Availability-Engine.md` |
| Customer booking journey | `02-Domains/Public-Booking-Flow.md` |
| Cancellation windows and penalties | `02-Domains/Cancellation-and-Penalties.md` |
| OTP and the three bypass cases | `02-Domains/OTP-Verification.md` |
| Roles and permission matrix | `02-Domains/Roles-and-Permissions.md` |
| Tenant scoping | `02-Domains/Multi-Tenancy.md` |
| Complete endpoint map | `03-Architecture/API-Surface.md` |
| Every model and relation | `03-Architecture/Data-Model.md` |
| Rate limits, SSRF, upload hardening | `03-Architecture/Security-Controls.md` |
| Colour tokens, light/dark themes, which routes are themed | `03-Architecture/Theming-and-Design-Tokens.md` |

---

## Tech Stack
- **Monorepo**: pnpm workspaces + Turborepo
- **API**: Node.js + Express + Prisma (PostgreSQL)
- **Web**: Next.js 14 (App Router) + Tailwind CSS
- **Mobile**: Expo (React Native)
- **Auth**: JWT (role-encoded) + refresh tokens
- **Payments**: Casys (Macedonian processor) — abstracted behind a service layer
- **SMS**: Twilio / custom gateway (OTP delivery only)
- **Storage**: Cloudflare R2

## Project Structure
```
apps/
  api/      Express REST API
  web/      Next.js frontend
  mobile/   Expo app (early stage)
packages/
  db/       Prisma schema + migrations
  types/    Shared TypeScript types
  utils/    Pure utility functions (phone, slots, deposit, datetime)
  config/   Shared constants (OTP, booking windows, cancellation)
  ui/       Shared React component library
```

## Running the Project
```bash
pnpm dev           # start all apps
pnpm build         # build all apps
pnpm test          # run all tests
pnpm db:migrate    # run Prisma migrations
pnpm db:studio     # open Prisma Studio
```

---

## Testing Rules

### Mandatory: Tests Before Push
A Husky `pre-push` hook runs `pnpm turbo run test` before every `git push`. A failed test blocks the push. Fix the tests — never skip the hook.

### Framework: Vitest
All packages use [Vitest](https://vitest.dev/). Import from `vitest` explicitly in every test file:
```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
```

### File Naming
Test files live **next to the source file** they test (co-located):
```
src/services/booking.service.ts
src/services/booking.service.test.ts   ← test goes here
```
Use `.test.ts` for Node files and `.test.tsx` for React component files.

### Coverage Threshold: 80%
Every tested package enforces **80% line and branch coverage**. The build fails if coverage drops below this. Configured in each package's `vitest.config.ts`.

### What Must Be Tested
- **Every new service** in `apps/api/src/services/` needs unit tests with a mocked Prisma client.
- **Every new utility function** in `packages/utils/src/` needs unit tests (pure functions, no mocking needed).
- **Every new UI component** in `packages/ui/src/` needs component tests with `@testing-library/react`.
- **Every new middleware** in `apps/api/src/middleware/` needs unit tests.

### Mocking Prisma in API Service Tests
Use `vi.hoisted()` + `vi.mock()` to replace the Prisma singleton with a mock object:
```ts
const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.$transaction = vi.fn((fn: any) => fn(self));
  self.booking = { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() };
  // add other models as needed
  return self;
});

vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} })); // prevent real PrismaClient instantiation
```

Mock external services too:
```ts
vi.mock("../services/notification.service", () => ({
  sendSms: vi.fn().mockResolvedValue(undefined),
}));
```

Use `vi.clearAllMocks()` in `beforeEach` to reset call counts between tests.

### Running Tests
```bash
# All packages
pnpm turbo run test

# Single package
pnpm --filter @bookit/utils test
pnpm --filter @bookit/api test
pnpm --filter @bookit/ui test

# Watch mode (during development)
pnpm --filter @bookit/utils exec vitest
```

---

## Architecture Rules

### Role Enforcement
- Five roles: `internalAdmin`, `internalManager`, `clientAdmin`, `clientManager`, `user`
- Role is encoded in the JWT and checked at every API endpoint
- Frontend role-gating is cosmetic only — never the sole protection

### Business Logic Is Backend-Only
- Never calculate cancellation penalties or deposit amounts on the frontend
- The frontend displays what the API returns

### OTP Bypass Conditions (the only three valid cases)
1. Customer pays a deposit via Casys → booking confirmed immediately
2. `clientManager` manually adds a booking → OTP skipped
3. (v2) Registered customer with a verified phone → TBD

### Multi-tenancy
- Every client-scoped query must filter by `businessId` from the JWT
- Use `tenantGuard` middleware + `assertBusinessScope()` helper for all client routes

### Cancellation Windows
| Hours before appointment | Penalty |
|--------------------------|---------|
| > 24h | Free cancel |
| 12–24h | 50% of service price (configurable, Phase 5) |
| < 12h | Full service price (no-show) |

### Phone Numbers
- All phones stored in E.164 format (`+389XXXXXXXX`)
- Use `normalizePhone()` from `@bookit/utils` before storing
- Banned phones are blocked at the SMS OTP verification step

### IDs
- All primary keys are UUIDs — never expose sequential integers in URLs

### Payments
- All payment logic goes through the Casys abstraction layer
- Never store raw card data

---

## CI / GitHub Actions
The CI workflow (`.github/workflows/ci.yml`) runs on every push to `main` and `dev`, on all PRs,
and on manual dispatch:
1. Installs dependencies
2. Generates Prisma client
3. Runs all tests (`pnpm turbo run test:coverage`)
4. Builds all apps (only if tests pass)
5. **Deploys** — only after 1–4 pass in the same run:
   - push to `dev` → **dev** (Railway `dev` + Vercel preview on `calendra-dev.vercel.app`), automatically
   - push to `main` → nothing; `main` can be ahead of production
   - Actions → CI → **Run workflow** on `main`, type `production` → **production**

| | Git | API (Railway) | Web (Vercel) | DB (Neon) |
|---|---|---|---|---|
| dev | `dev` | `dev` env | Preview + `VERCEL_DEV_ALIAS` (`calendra-dev.vercel.app`) | branch `dev` |
| production | `main` | `production` env (`api.calendra.mk`) | Production (`calendra.mk`) | production branch |

### CI is the gate, not a notification

Auto-deploy is **disabled** on both platforms (`apps/web/vercel.json` turns Vercel Git deploys off
for every branch; Railway's deploy trigger is off in both environments). Every `deploy-*` job
declares `needs: [test, build]`, so a red test makes the deploy unreachable rather than late.

The production go-ahead is a `workflow_dispatch`, not an Environment approval — neither branch
protection nor Environment reviewers are available for a private repo on a personal Free plan.
See `Calendra_brain/05-Decisions/ADR-0004-CI-Gated-Deploys.md` and `ADR-0006-Dev-Prod-Environments.md`.

Prisma reads `DATABASE_URL` (Neon **pooled**) at runtime and `DIRECT_URL` (Neon **direct**) for
migrations. Both must be set wherever the API boots.

Deploys require these in GitHub → Settings → Secrets and variables → Actions:
secrets `RAILWAY_TOKEN` (production), `RAILWAY_TOKEN_DEV`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`,
`VERCEL_PROJECT_ID`; variables `RAILWAY_SERVICE`, `VERCEL_DEV_ALIAS` (optional
`RAILWAY_DEV_ENVIRONMENT`, default `dev`). Never name a CI env var `RAILWAY_ENV` — the Railway CLI reads it to choose its own backend. Dashboard setup:
`Calendra_brain/06-Resources/Environment-Setup-Runbook.md`.
