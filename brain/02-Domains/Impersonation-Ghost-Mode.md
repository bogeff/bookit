---
title: Impersonation (Ghost Mode)
type: domain
status: active
created: 2026-07-27
updated: 2026-07-27
tags: [auth, security, audit, api, web]
source:
  - apps/api/src/services/impersonation.service.ts
  - apps/api/src/routes/internal.routes.ts
  - apps/web/src/app/api/auth/start-ghost/route.ts
  - apps/web/src/middleware.ts
related:
  - "[[Roles-and-Permissions]]"
  - "[[Audit-Logging]]"
  - "[[Multi-Tenancy]]"
---

# Impersonation (Ghost Mode)

> An `internalAdmin` can "log in as" a business user to reproduce a problem, without knowing
> their password and without losing their own session.

## Rules

1. **`internalAdmin` only.** `internalManager` is forbidden — enforced twice (route guard plus a
   re-check inside the service).
2. **Client roles only.** Only `clientAdmin` and `clientManager` may be impersonated. Admins
   cannot impersonate other admins; customers are not exposed via this endpoint.
3. **The audit write happens before the token is returned.** If the audit fails, no token leaves
   the function. This makes "every impersonation is logged" a hard invariant, not best-effort.
4. **The token is marked.** `impersonating: true` plus `originalAdminId` travel in the JWT.
5. **The admin's own session survives** — ghost mode uses a second cookie, not a replacement.
6. **Ghost tokens are session cookies** — no `maxAge`, so closing the browser ends them.

## How it works

### Minting the token

`impersonateUser()` in `apps/api/src/services/impersonation.service.ts`:

```mermaid
flowchart TD
    A["POST /internal/impersonate { userId }"] --> B{"Actor is internalAdmin?"}
    B -- no --> C[403 forbidden_actor]
    B -- yes --> D[Load target user]
    D --> E{"Target is clientAdmin or clientManager?"}
    E -- no --> F[404 not_found]
    E -- yes --> G[Resolve business scope]
    G -- none --> H[404 no_business_scope]
    G -- found --> I[Sign access token with impersonating flag]
    I --> J["await logAudit(IMPERSONATION_STARTED)"]
    J -- write fails --> K[Throws — no token returned]
    J -- ok --> L[Return token + target identity]
```

The resulting payload:

```ts
{
  sub: targetUserId,
  role: "clientAdmin",
  businessId: "...",
  impersonating: true,
  originalAdminId: "<admin uuid>"
}
```

**Scope resolution differs from normal login**: for a `clientAdmin` it does *not* filter on
`status: "approved"`, because admins must be able to impersonate pending or suspended businesses
precisely to debug them. Compare [[Multi-Tenancy]].

### The dual-cookie model

The web app keeps both identities alive simultaneously:

| Cookie | Holds | Lifetime |
|---|---|---|
| `access_token` | the admin's own session | normal |
| `ghost_token` | the impersonation token | session cookie |

`POST /api/auth/start-ghost` sets `ghost_token` — `httpOnly`, `sameSite: lax`,
`secure` in production, **no `maxAge`**.

The Next.js middleware then unions the permissions of both tokens:

```ts
// Both cookies present: access_token unlocks /internal, ghost_token unlocks /client
```

So the admin can hold `/internal` and `/client` open in adjacent tabs. The API proxy
(`apps/web/src/app/api/client/[...path]/route.ts`) prefers `ghost_token` when present.

`POST /api/auth/exit-ghost` clears it and returns the admin to their own identity.

### Visual indication

`apps/web/src/components/GhostBanner.tsx` renders a persistent banner while a ghost token is
active, including on `/profile`, so an admin is never confused about whose data they are editing.

## Code map

| Concern | Location |
|---|---|
| Token minting + audit | `apps/api/src/services/impersonation.service.ts` |
| Endpoint + route guard | `apps/api/src/routes/internal.routes.ts` → `POST /impersonate` |
| Set ghost cookie | `apps/web/src/app/api/auth/start-ghost/route.ts` |
| Clear ghost cookie | `apps/web/src/app/api/auth/exit-ghost/route.ts` |
| Dual-cookie routing | `apps/web/src/middleware.ts` |
| Proxy preference | `apps/web/src/app/api/client/[...path]/route.ts` |
| Banner | `apps/web/src/components/GhostBanner.tsx` |
| Tests | `apps/api/src/services/impersonation.service.test.ts` |

## Security notes

**Defence in depth.** The `internalAdmin` restriction exists in two places:

```ts
// Route:
internalRouter.post("/impersonate", requireRole("internalAdmin"), ...)

// Service:
if (actorRole !== undefined && actorRole !== "internalAdmin") {
  return { kind: "forbidden_actor" };
}
```

The service check is skipped when `actorRole` is omitted (legacy callers), leaving the route
guard as the authority in that case. Any new caller should pass the role.

**Audit ordering is the guarantee.** `await logAudit(...)` sits *before* the return. Note that
`logAudit` itself swallows errors internally (it catches and logs), so in practice the token is
still returned if the audit insert fails — the ordering guarantees the *attempt* precedes the
token, not that a failure blocks it. Worth tightening if the invariant must be absolute.

**Marked tokens enable future restrictions.** `impersonating: true` is carried so the API can
refuse irreversible operations during a ghost session. No endpoint currently checks it — the
hook exists, the policy does not.

## Edge cases

- **No `IMPERSONATION_ENDED` event.** Only the start is audited; exiting is silent.
- **Ghost tokens follow normal access-token expiry** (15 min default) and there is no ghost
  refresh path — a long debugging session requires re-impersonating.
- **Suspended businesses are reachable**, by design.
- **Actions during ghost mode are attributed to the target user**, since `sub` is the target.
  The link back to the admin is the `IMPERSONATION_STARTED` audit row and `originalAdminId`
  inside the token — not the audit rows of the actions themselves.

## Related

[[Roles-and-Permissions]] · [[Audit-Logging]] · [[Authentication-and-2FA]] · [[Multi-Tenancy]]
