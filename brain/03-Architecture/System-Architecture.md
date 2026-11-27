---
title: System Architecture
type: architecture
status: active
created: 2026-07-27
updated: 2026-10-20
tags: [api, web, config, overview]
source:
  - apps/api/src/app.ts
  - apps/web/src/middleware.ts
  - turbo.json
related:
  - "[[Monorepo-Layout]]"
  - "[[API-Surface]]"
  - "[[Security-Controls]]"
---

# System Architecture

> The big picture: three apps, five shared packages, one Postgres database.

## Topology

```mermaid
flowchart TB
    subgraph Clients
        C1[Customer browser]
        C2[Business staff]
        C3[Platform operator]
        C4["Mobile (Expo, stub)"]
    end

    subgraph Web["apps/web — Next.js 14 App Router"]
        RG["Route groups: (public) (client) (internal) (user)"]
        MW["middleware.ts — role-based routing"]
        PX["/api/* — BFF proxy, holds httpOnly cookies"]
    end

    subgraph API["apps/api — Express"]
        RT["Routers: auth · registrations · public · client · internal · upload"]
        MD["Middleware: authenticate · requireRole · tenantGuard · rate limits"]
        SV["Services: booking · availability · auth · otp · payout · notification · audit"]
    end

    DB[(PostgreSQL via Prisma)]
    SMS[Twilio / custom gateway]
    SMTP[SMTP]
    R2[Cloudflare R2]

    C1 --> Web
    C2 --> Web
    C3 --> Web
    C4 -.-> API
    Web --> PX --> API
    RT --> MD --> SV --> DB
    SV --> SMS
    SV --> SMTP
    API --> R2
```

## The two-hop request path

The browser does **not** call the Express API directly. It calls Next.js route handlers, which
proxy onward. That indirection buys one thing that matters: **tokens live in `httpOnly` cookies**
the browser's JavaScript cannot read.

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as Next.js route handler
    participant E as Express API
    participant D as Postgres

    B->>N: fetch("/api/client/services") — cookies attached
    N->>N: Read access_token (or ghost_token) from cookie jar
    N->>E: GET /api/v1/client/services + Authorization: Bearer
    E->>E: authenticate → requireRole → tenantGuard
    E->>D: Query scoped by businessId
    D-->>E: Rows
    E-->>N: { success: true, data }
    N-->>B: same payload
```

The catch-all proxies are `apps/web/src/app/api/client/[...path]/route.ts` and
`.../api/v1/internal/[...path]/route.ts`. During impersonation the proxy prefers `ghost_token`.
→ [[Impersonation-Ghost-Mode]]

## API middleware stack

`apps/api/src/app.ts`, in order:

| Order | Middleware | Purpose |
|---|---|---|
| 1 | `trust proxy: 1` | Real client IP from `X-Forwarded-For`, one hop only — a longer chain would let an attacker spoof IPs and defeat rate limiting |
| 2 | `helmet()` | Security headers; `crossOriginResourcePolicy: cross-origin` so uploaded logos load |
| 3 | `express.json({ limit: "1mb" })` | Body parsing with a size cap |
| 4 | `cookieParser()` | Reads the `trusted_device` cookie |
| 5 | `cors({ origin: parseCorsOrigins(CORS_ORIGIN), credentials: true })` | Exact list of origins, comma-separated |
| 6 | `/uploads` static | Local-disk logo fallback |
| 7 | `/health` | Liveness probe |
| 8 | Routers | See [[API-Surface]] |
| 9 | 404 fallback | Structured JSON |
| 10 | Error handler | Logs, returns generic `INTERNAL_ERROR` — never leaks internals |

## Response envelope

Every endpoint returns one of two shapes:

```ts
{ success: true,  data: T }
{ success: false, error: { code: string, message: string, details?: unknown } }
```

Helpers in `apps/api/src/lib/respond.ts` (`ok`, `created`, `badRequest`, `unauthorized`,
`notFound`, `conflict`, `noContent`, `error`, `parseBody`) keep this consistent.

`asyncHandler()` in `apps/api/src/lib/async-handler.ts` wraps async route handlers so a rejected
promise reaches the Express error handler instead of hanging the request.

## Layering

```
Route      → HTTP concerns: validation (Zod), status codes, response shape
  ↓
Service    → Business logic, transactions, orchestration
  ↓
Prisma     → Data access
```

with **pure functions** in `packages/utils` for anything that needs no I/O — slot generation,
penalty maths, deposit calculation, phone normalisation, date handling.

That last layer is the deliberate design choice: the hardest logic in the system
([[Availability-Engine]], [[Cancellation-and-Penalties]]) is pure, so it is exhaustively testable
without a database or a clock.

**Service extraction is partial.** Some domains (booking, availability, auth, payout) live in
services; others (services CRUD, staff, analytics, subscriptions) still sit inline in the route
files — `client.routes.ts` is ~1,200 lines and `internal.routes.ts` ~1,450. → [[Backlog]] IMP-08

## Background work

There is no job runner. Two `setInterval` timers start in `apps/api/src/index.ts` after the
server binds, and both are cleared in the shutdown path:

| Timer | Every | Does |
|---|---|---|
| `checkOnboardingSLA()` | 1 hour | Flags businesses past their onboarding SLA → [[Onboarding]] |
| `startReminderWorker()` | `REMINDER_QUEUE_POLL_MINUTES` (5) | Drains `ReminderQueue` → [[Notifications]] |

> **Both are in-process and per-instance.** That is fine while the API runs as a single
> container, and it is the same property IMP-01 flags about the rate limiters. The reminder
> worker is written so a second instance would still be *correct* — it claims each row with a
> conditional update before sending — but nothing coordinates the two, and the SLA check has no
> such guard. A real scheduler is the answer before scaling out.

## Frontend structure

Next.js App Router route groups map to audiences:

| Group | Path | Audience |
|---|---|---|
| `(public)` | `/`, `/book/[slug]`, `/login`, `/signup` | Anyone |
| `(client)` | `/client/*` | Business users |
| `(internal)` | `/internal/*` | Platform operators |
| `(user)` | `/user/*` | Registered customers |

`middleware.ts` decodes the JWT (without verifying — routing only) and enforces prefix access.
→ [[Roles-and-Permissions]]

React context providers handle cross-cutting UI state: `LanguageContext` (mk/en/sq),
`ThemeContext` (light/dark, remembered per surface → [[Theming-and-Design-Tokens]]),
`LoginModalContext`, `RegisterModalContext`, `SetupWarningsContext`.

`ForgotPasswordModalContext` is still on disk but no longer mounted — forgot-password became a
step of the login modal. → [[Backlog]] DISC-16

## Deployment

| | |
|---|---|
| Build orchestration | Turborepo (`turbo.json`) |
| Package manager | pnpm workspaces |
| API host | Railway (`railway.toml`, `Dockerfile`) |
| Web host | Vercel |
| Storage | Cloudflare R2, S3-compatible |
| CI | GitHub Actions — install → generate Prisma → test → build |

CI runs on every push to `main` and `dev` and on all PRs; build runs only if tests pass. Green `dev` deploys to dev automatically; production deploys only on a manual dispatch. → [[Deployment-Pipeline]]
A Husky `pre-push` hook runs the full test suite locally. → [[Testing-Standards]]

## Related

[[Monorepo-Layout]] · [[API-Surface]] · [[Data-Model]] · [[Security-Controls]] · [[Testing-Standards]] · [[Theming-and-Design-Tokens]]
