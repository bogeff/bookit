---
title: Multi-Tenancy
type: domain
status: active
created: 2026-07-27
updated: 2026-07-27
tags: [tenancy, security, api]
source:
  - apps/api/src/middleware/tenant.middleware.ts
  - apps/api/src/routes/client.routes.ts
  - apps/api/src/services/auth.service.ts
related:
  - "[[Roles-and-Permissions]]"
  - "[[Security-Controls]]"
  - "[[Data-Model]]"
---

# Multi-Tenancy

> Every business is a tenant. A tenant must never see or touch another tenant's data.
> The `businessId` claim in the JWT is the boundary.

## Rules

1. **Every client-scoped query filters by `businessId` from the JWT.** Never from the request
   body, never from a query param, never from a URL segment.
2. **`tenantGuard` runs on every `/api/v1/client` route.** No token scope → 403.
3. **Foreign IDs are verified, not trusted.** When a caller supplies `serviceId` or `staffId`,
   the handler confirms the row belongs to the caller's business before using it.
4. **Scope is derived at login**, not supplied by the client.
5. **Internal roles have no `businessId`** — they are platform-wide by design and use a separate
   router.

## How it works

### Where scope comes from

`resolveBusinessIdForUser()` in `apps/api/src/services/auth.service.ts`:

| Role | Resolution |
|---|---|
| `clientAdmin` | First `Business` where `ownerId = userId` **and** `status = "approved"` |
| `clientManager` | `businessId` of their first active `StaffMember` row |
| everyone else | `undefined` |

The result is embedded in the access token:

```ts
{ sub: userId, role: "clientAdmin", businessId: "uuid-of-business" }
```

Recomputed on every login and every refresh, so approval or staff deactivation takes effect
within one token cycle.

> A `clientAdmin` whose business is still `pending` gets **no** `businessId` — `tenantGuard`
> then blocks the whole client portal until an admin approves. → [[Business-Registration-Lifecycle]]

### The guard

```mermaid
flowchart LR
    A[Request to /api/v1/client/*] --> B["authenticate()"]
    B --> C["requireRole(clientAdmin, clientManager)"]
    C --> D["tenantGuard()"]
    D -- no businessId --> E[403 No business scope in token]
    D -- present --> F["Handler: biz(req) → req.user.businessId"]
    F --> G[Every query filtered by businessId]
```

Applied once at the router level:

```ts
clientRouter.use(authenticate, requireRole("clientAdmin", "clientManager"), tenantGuard);
```

Handlers then read scope through a single helper:

```ts
function biz(req: Request): string {
  return req.user.businessId!;
}
```

The non-null assertion is safe precisely because `tenantGuard` already ran.

### The two enforcement patterns

**Pattern 1 — filter in the query** (the default):

```ts
const service = await prisma.service.findFirst({
  where: { id: serviceId, businessId: biz(req), isActive: true },
});
if (!service) return 404;
```

A foreign `serviceId` simply yields no row → 404. The caller cannot distinguish "does not exist"
from "belongs to someone else", which is the desired behaviour.

**Pattern 2 — `assertBusinessScope()`** for when the row is already loaded:

```ts
if (!assertBusinessScope(res, resource.businessId, req.user.businessId)) return;
```

Sends a 403 and returns `false` on mismatch.

### Defence inside services

Tenant checks are not left to routes alone. `createBooking()` re-verifies that the supplied
`staffId` belongs to the passed `businessId`:

```ts
if (!staff || staff.businessId !== businessId || !staff.isActive) {
  throw new Error("STAFF_NOT_FOUND");
}
```

This matters most on the **public** booking path, where there is no JWT at all — the business is
resolved from the URL slug, and the staff/service IDs come from the request body. Without this
check a caller could attach a booking to another business's staff member.

## Tenant-scoped models

Every model below carries `businessId` (directly or through a parent) and must be filtered:

`StaffMember` · `Service` · `BusinessHours` · `BusinessBreak` · `BusinessClosure` ·
`StaffScheduleOverride` (via staff) · `Booking` · `DepositConfig` · `BusinessBalance` ·
`Subscription` · `Payout` · `PayoutLog` · `Review` · `AuditLog` (nullable) ·
`AdminNotification` (via `targetBusinessId`)

**Not tenant-scoped:** `User`, `BannedPhone`, `BannedEmail`, `OtpCode`, `RefreshToken`,
`TrustedDevice`, `PlatformConfig`, `HomepageConfig`, `SubscriptionModel`, `NotificationLog`.

## Code map

| Concern | Location |
|---|---|
| `tenantGuard`, `assertBusinessScope` | `apps/api/src/middleware/tenant.middleware.ts` |
| Scope resolution | `apps/api/src/services/auth.service.ts` → `resolveBusinessIdForUser()` |
| Router wiring | `apps/api/src/routes/client.routes.ts` (line ~22) |
| Service-level defence | `apps/api/src/services/booking.service.ts` |
| Cross-tenant tests | `apps/api/src/integration/security.integration.test.ts` |

## Edge cases

- **Multiple businesses per owner** — the schema allows `Business[]` per owner, but
  `resolveBusinessIdForUser` takes `findFirst`. One owner with two approved businesses will only
  ever reach one of them. Effectively one-business-per-owner today.
- **Staff at multiple businesses** — same story: `findFirst` on the active staff row.
- **Audit logs are dual-purpose** — `AuditLog.businessId` is nullable: `null` for platform-wide
  admin actions, set for tenant actions. The client-facing audit endpoint filters by it.
- **Impersonation crosses the boundary intentionally** — an internal admin receives a token
  scoped to the target's business. That is the one sanctioned crossing, and it is always audited.
  → [[Impersonation-Ghost-Mode]]
- **Notifications need care** — bell queries filter on `targetAudience` *and* on
  `targetType`/`targetBusinessId`. A past bug leaked internal notifications to clients by
  omitting the audience filter (commit `7999020`). → [[Notifications]]

## Related

[[Roles-and-Permissions]] · [[Security-Controls]] · [[Impersonation-Ghost-Mode]] · [[Data-Model]]
