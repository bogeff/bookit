# BookIt — Local Dev Rules

## The one URL rule

**The browser only ever talks to `http://localhost:3000`. Period.**

- Open the app at `http://localhost:3000` — never `http://localhost:4000`, never
  `http://127.0.0.1:4000`.
- All client-side `fetch(...)` calls **must** use **relative** paths like
  `/api/v1/public/subscription-models`. Never include a host, port, or
  `${API_URL}` in client code.
- Next.js (port 3000) proxies `/api/v1/*` to the Express API (port 4000) via
  `rewrites()` in [apps/web/next.config.js](apps/web/next.config.js). The
  browser never sees port 4000 — same-origin, no CORS, no mixed `localhost` vs
  `127.0.0.1` mess.

## Architecture

```
Browser (localhost:3000)
    │
    ├─► /api/auth/*, /api/profile, /api/client/*, /api/internal/*,
    │   /api/v1/internal/* …  →  Next.js Route Handler
    │                            (app/api/.../route.ts)
    │                                │
    │                                ▼  (server-side, adds auth token)
    │                            Express API (localhost:4000)
    │
    └─► /api/v1/public/*, /api/v1/registrations, /api/v1/public/upload/* …
        →  Next.js rewrite  →  Express API (localhost:4000)
```

| Path the browser hits             | Handled by                                | When                                           |
|-----------------------------------|-------------------------------------------|------------------------------------------------|
| `/api/v1/public/*`                | Next.js rewrite → Express                 | unauthenticated public endpoints               |
| `/api/v1/registrations`           | Next.js rewrite → Express                 | public business registration                   |
| `/api/v1/internal/*`              | Route handler at `app/api/v1/internal/`   | internal admin — auth token injected server-side |
| `/api/client/*`                   | Route handler at `app/api/client/`        | client portal — ghost-token aware              |
| `/api/auth/*`, `/api/profile`     | Dedicated route handlers                  | sets/clears httpOnly cookies                   |

## Env vars (web app)

- `API_BACKEND_URL` — **server-only**. Where Next.js's rewrites and route
  handlers reach the Express API. Defaults to `http://localhost:4000` in dev.
- There is **no** `NEXT_PUBLIC_API_URL`. Browser code never knows the backend
  URL — it always uses relative paths.

## Rules for any new code

1. **Client component (`'use client'`)**: write `fetch('/api/v1/...')`. Do not
   declare an `API_URL` constant. Do not read any env var for the API host.
2. **Server route handler (`app/api/.../route.ts`)**: use
   `process.env.API_BACKEND_URL ?? 'http://localhost:4000'`. Never use
   `NEXT_PUBLIC_*` for the backend URL.
3. **Adding a new public endpoint**: nothing to wire up — the rewrite catches
   `/api/v1/*` automatically.
4. **Adding a new authenticated endpoint**: either extend an existing proxy
   route handler (`app/api/v1/internal/[...path]`, `app/api/client/[...path]`)
   or add a dedicated route handler that pulls the access token via
   `getAccessToken()` from `@/lib/auth`.

## Running locally

```
pnpm dev        # turbo runs apps/api on :4000 and apps/web on :3000
```

Then open **http://localhost:3000** and do everything from there.
