---
title: Roles and Permissions
type: domain
status: active
created: 2026-07-27
updated: 2026-12-02
tags: [auth, tenancy, security, api]
source:
  - packages/config/src/roles.ts
  - apps/api/src/middleware/auth.middleware.ts
  - apps/web/src/middleware.ts
related:
  - "[[Multi-Tenancy]]"
  - "[[Authentication-and-2FA]]"
  - "[[Impersonation-Ghost-Mode]]"
---

# Roles and Permissions

> Five roles, encoded in the JWT, checked at every endpoint.
> **Frontend gating is cosmetic — the API is the security boundary.**

## The five roles

| Role | Group | Scope | Purpose |
|---|---|---|---|
| `internalAdmin` | Internal | Platform-wide | Full operator access: approvals, billing, impersonation, config |
| `internalManager` | Internal | Platform-wide | Operator access **minus** impersonation, audit deletion, platform config, internal password resets |
| `clientAdmin` | Client | One business | Business owner: services, staff, hours, deposits, finance |
| `clientManager` | Client | One business | Staff member: schedule and appointments only, no finance |
| `user` | Customer | Own bookings | Registered customer |

Declared in `packages/config/src/roles.ts`:

```ts
ROLE_HIERARCHY  = [internalAdmin, internalManager, clientAdmin, clientManager, user]
INTERNAL_ROLES  = [internalAdmin, internalManager]
CLIENT_ROLES    = [clientAdmin, clientManager]
FINANCIAL_ROLES = [internalAdmin, clientAdmin]
```

`ROLE_HIERARCHY` is ordered most- to least-privileged, but enforcement is **not** hierarchical —
`requireRole()` does an exact-membership check, not a "this role or better" check.

## Enforcement

### Two middleware layers

```mermaid
flowchart LR
    A[Request] --> B["authenticate()"]
    B -- no Bearer token --> X[401 UNAUTHORIZED]
    B -- valid --> C["requireRole(...)"]
    C -- role not in list --> Y[403 FORBIDDEN]
    C -- allowed --> D["tenantGuard()"]
    D -- no businessId in JWT --> Z[403 FORBIDDEN]
    D -- scoped --> E[Handler]
```

- **`authenticate`** — parses `Authorization: Bearer <jwt>`, verifies it, attaches the payload to
  `req.user`.
- **`requireRole(...roles)`** — exact membership test.
- **`tenantGuard`** — client routes only; requires `businessId` on the token. → [[Multi-Tenancy]]

### Router-level defaults

| Router | Applied to every route |
|---|---|
| `/api/v1/internal` | `authenticate` + `requireRole("internalAdmin", "internalManager")` |
| `/api/v1/client` | `authenticate` + `requireRole("clientAdmin", "clientManager")` + `tenantGuard` |
| `/api/v1/public` | none — open |
| `/api/v1/auth` | mixed; `authenticate` per-route |

Individual routes then narrow further.

## Permission matrix

### Within a business (`/api/v1/client`)

| Capability | `clientAdmin` | `clientManager` |
|---|---|---|
| View business profile | ✅ | ✅ |
| Edit business profile | ✅ | ❌ |
| Calendar (iCal) sync | ✅ | ❌ |
| View services / staff | ✅ | ✅ |
| Create / edit / delete services | ✅ | ❌ |
| Create / edit / delete staff | ✅ | ❌ |
| Set staff schedule overrides | ✅ | ❌ |
| Set business hours | ✅ | ❌ |
| Configure deposits | ✅ | ❌ |
| Manage closures | ✅ | ❌ |
| **View / create / edit / cancel appointments** | ✅ | ✅ |
| **Analytics & revenue** | ✅ | ❌ |
| Subscription | ✅ | ✅ |
| Audit logs | ✅ | ✅ |

The line: **`clientManager` runs the diary; `clientAdmin` runs the business.**

> ⚠️ **That line and the `Subscription` row above disagree, and the code sides with the row.**
> The role summary says `clientManager` is "schedule and appointments only, no finance", but
> `PUT /client/subscription` (`client.routes.ts:1300`) carries no `requireRole` and no inline
> check, so a `clientManager` can change the business's paid plan — while every neighbouring
> write on that router is gated. Verified in the source 2026-12-02, not inferred from this table.
> Whether that is intended is **DISC-34**; until it is settled the UI follows the API rather than
> inventing a boundary the server will not enforce. → [[Backlog]]

### Platform (`/api/v1/internal`)

| Capability | `internalAdmin` | `internalManager` |
|---|---|---|
| Registrations, approve/suspend | ✅ | ✅ |
| Businesses, appointments, dashboard | ✅ | ✅ |
| Subscription models, homepage config | ✅ | ✅ |
| Payouts | ✅ | ✅ |
| Notifications | ✅ | ✅ |
| **Impersonate a client user** | ✅ | ❌ |
| **Delete an audit log entry** | ✅ | ❌ |
| **Platform config (2FA trust days)** | ✅ | ❌ |
| **Toggle / reset a business's 2FA** | ✅ | ❌ |
| **Reset an *internal* user's password** | ✅ | ❌ |
| Reset a *client* user's password | ✅ | ✅ |

The `internalManager` exclusions all guard against privilege escalation — an operator without
full trust must not be able to seize an admin session or erase the record of having tried.

## Frontend routing

`apps/web/src/middleware.ts` maps roles to path prefixes and landing pages:

| Role | Prefix | Home |
|---|---|---|
| `internalAdmin` / `internalManager` | `/internal` | `/internal/dashboard` |
| `clientAdmin` | `/client` | `/client/dashboard` |
| `clientManager` | `/client` | `/client/schedule` |
| `user` | `/user` | `/user/bookings` |

`/profile` is shared by all authenticated roles. Unauthenticated requests to a protected path
redirect home with `?login=1&next=<path>`.

> ⚠️ The Next.js middleware **decodes** the JWT without verifying its signature — deliberately.
> It makes routing decisions only; the API verifies for real. Never treat a frontend role check
> as protection.

## Code map

| Concern | Location |
|---|---|
| Role constants | `packages/config/src/roles.ts` |
| Role type | `packages/types/src/index.ts` |
| `authenticate`, `requireRole` | `apps/api/src/middleware/auth.middleware.ts` |
| `tenantGuard`, `assertBusinessScope` | `apps/api/src/middleware/tenant.middleware.ts` |
| Frontend routing | `apps/web/src/middleware.ts` |
| Role in JWT | `apps/api/src/lib/jwt.ts` |

## Edge cases

- **Role changes need a new token.** The role is baked into a 15-minute access token; a change
  takes effect at the next refresh.
- **`user` has almost no API surface.** The role exists and routes to `/user/bookings`, but there
  is no `/api/v1/user` router — the page reads from public endpoints.
- **`clientManager` scope comes from `StaffMember`** — via an active staff row linking `userId`
  to a business. Deactivating the staff row removes their scope at next login.
- **A `clientAdmin` with a pending business gets no `businessId`** — `resolveBusinessIdForUser()`
  filters on `status: "approved"`, so `tenantGuard` blocks them until approval.

## Related

[[Multi-Tenancy]] · [[Authentication-and-2FA]] · [[Impersonation-Ghost-Mode]] · [[Audit-Logging]]
