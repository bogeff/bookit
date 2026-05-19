# Calendra — Developer Reference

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
The CI workflow (`.github/workflows/ci.yml`) runs on every push to `main` and on all PRs:
1. Installs dependencies
2. Generates Prisma client
3. Runs all tests (`pnpm turbo run test`)
4. Builds all apps (only if tests pass)

To block Vercel deployments on test failure: go to **GitHub → Settings → Branches → Branch protection rules for `main`** and add `CI / Test` as a required status check.
