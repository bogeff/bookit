---
title: Monorepo Layout
type: architecture
status: active
created: 2026-07-27
updated: 2026-07-27
tags: [config, api, web, utils]
source:
  - pnpm-workspace.yaml
  - turbo.json
  - package.json
related:
  - "[[System-Architecture]]"
  - "[[Testing-Standards]]"
---

# Monorepo Layout

> pnpm workspaces + Turborepo. Three apps consume five shared packages.

## The tree

```
bookit-project/
├── apps/
│   ├── api/       Express REST API          → @bookit/api
│   ├── web/       Next.js 14 App Router     → @bookit/web
│   └── mobile/    Expo (stub)               → @bookit/mobile
├── packages/
│   ├── db/        Prisma schema + client    → @bookit/db
│   ├── types/     Shared TypeScript types   → @bookit/types
│   ├── utils/     Pure functions            → @bookit/utils
│   ├── config/    Constants + SMS templates → @bookit/config
│   └── ui/        React components          → @bookit/ui
├── .github/workflows/ci.yml
├── .husky/            pre-push hook
├── turbo.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── Dockerfile
└── railway.toml
```

> **Naming note.** The product is **Calendra**; the repo folder and the npm scope `@bookit/*`
> still carry the original *BookIt* name. Renaming the scope would touch every import — not worth
> it. Expect both names in the codebase.

## Dependency direction

```mermaid
flowchart TD
    API["apps/api"] --> DB["@bookit/db"]
    API --> TYPES["@bookit/types"]
    API --> UTILS["@bookit/utils"]
    API --> CONFIG["@bookit/config"]

    WEB["apps/web"] --> TYPES
    WEB --> UTILS
    WEB --> UI["@bookit/ui"]
    WEB --> CONFIG

    MOBILE["apps/mobile"] --> TYPES

    UTILS --> TYPES
    CONFIG --> TYPES
    UI --> TYPES
```

**Rules that keep this clean:**

1. **Packages never import apps.** The arrows only point downward.
2. **`@bookit/types` imports nothing.** It is the leaf — pure type declarations.
3. **`@bookit/utils` is I/O-free.** No DB, no `fetch`, no `process.env`, no `Date.now()` in the
   business-logic functions (callers pass the time in). This is what makes it exhaustively
   testable.
4. **`@bookit/db` is API-only.** The web app never touches Prisma directly; it goes through the
   API. → [[System-Architecture]]

## The packages

### `@bookit/types`
The shared vocabulary: `Role`, `BookingStatus`, `DepositMode`, `PaymentStatus`,
`BusinessStatus`, `SupportedLocale`, `JwtPayload`, `BookingTokenPayload`, `ApiResponse<T>` /
`ApiError`, `AvailableSlot`, `DepositConfig`.

These mirror the Prisma enums by hand — a schema enum change must be reflected here too.

### `@bookit/utils`
Pure functions, each with a co-located test file:

| Module | Provides |
|---|---|
| `slots.ts` | `generateSlots()` — the availability engine core → [[Availability-Engine]] |
| `deposit.ts` | `calculateDeposit()`, `calculateCancellationPenalty()` |
| `datetime.ts` | MK timezone conversion and formatting → [[Timezone-and-Localization]] |
| `phone.ts` | `normalizePhone()`, `isValidMKPhone()`, `maskPhone()` |
| `slug.ts` | `slugify()`, `generateBusinessSlug()` |
| `calendar.ts` | `getMonthGrid()`, `formatDateLocal()` for the date picker |

### `@bookit/config`
Constants and content that must not drift between apps:

- `booking.ts` — OTP settings, cancellation windows, reminder offsets, rate-limit defaults
- `roles.ts` — role groupings
- `sms.ts` — SMS templates in mk/en/sq + `renderSmsTemplate()`

### `@bookit/db`
Prisma schema, migrations, generated client, and seeds (`seed.ts`, `seed-pricing.ts`).
Re-exports `Prisma` so the API can use `Prisma.InputJsonValue` etc. → [[Data-Model]]

### `@bookit/ui`
Shared React components: `Avatar`, `Badge`, `Button`, `Drawer`, `Input`, `Modal`,
`TimeSlotGrid`. Each has a `.test.tsx` beside it.

## Commands

```bash
pnpm dev            # all apps
pnpm build          # all apps
pnpm test           # all packages
pnpm db:migrate     # Prisma migrations
pnpm db:studio      # Prisma Studio
```

Scoped:

```bash
pnpm --filter @bookit/api test
pnpm --filter @bookit/utils exec vitest    # watch mode
```

## Build gotchas

Two fixes worth knowing, both from recent commits:

- **`extensionAlias`** (commit `53a0484`) — webpack must resolve `.js` imports to `.ts` sources in
  workspace packages. Without it the Next.js build fails on shared-package imports.
- **`tsconfig.base.json` in the Docker image** (commit `2d2045c`) — `ts-node` needs it at runtime
  inside the container, so the Dockerfile copies it explicitly.

## Related

[[System-Architecture]] · [[Data-Model]] · [[Testing-Standards]] · [[Environment-Variables]]
