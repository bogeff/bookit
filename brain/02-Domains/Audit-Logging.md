---
title: Audit Logging
type: domain
status: active
created: 2026-07-27
updated: 2026-07-27
tags: [audit, security, api]
source:
  - apps/api/src/services/audit.service.ts
  - packages/db/prisma/schema.prisma
related:
  - "[[Impersonation-Ghost-Mode]]"
  - "[[Roles-and-Permissions]]"
  - "[[Multi-Tenancy]]"
---

# Audit Logging

> An append-only record of who did what. Surfaces in both portals as an activity feed and is the
> accountability mechanism behind impersonation and admin actions.

## Rules

1. **Auditing never breaks the operation.** `logAudit()` catches and logs its own errors —
   a failed audit write must not fail a user's action.
2. **Most call sites are fire-and-forget** (`void logAudit(...)`). Impersonation is the exception:
   it awaits. → [[Impersonation-Ghost-Mode]]
3. **`businessId` distinguishes scope** — `null` for platform-wide admin actions, set for
   tenant-scoped ones. The client-facing feed filters on it.
4. **Only `internalAdmin` may delete an entry.** `internalManager` cannot erase the record of
   their own actions.
5. **`targetId` must be a user UUID** — it is a foreign key to `users`.

## The model

| Field | Purpose |
|---|---|
| `actorId` | Who performed it (FK → `users`) |
| `targetId` | Affected user, nullable (FK → `users`) |
| `action` | Verb constant, e.g. `BUSINESS_APPROVED` |
| `entityType` | `service` \| `staff` \| `booking` \| `userProfile` \| `availability` \| `deposit` \| `subscription` \| `registration` \| `customer` \| `system` |
| `businessId` | Tenant scope, nullable |
| `metadata` | JSON — before/after values, names, reasons |
| `createdAt` | Indexed for time-ordered queries |

Indexed on `actorId`, `action`, `entityType`, `businessId`, and `createdAt`.

## Action vocabulary

Observed in the codebase:

| Action | Emitted from |
|---|---|
| `BUSINESS_APPROVED` / `BUSINESS_SUSPENDED` | Registration review |
| `BOOKING_CREATED_MANUAL` | Staff manual add |
| `BOOKING_UPDATED` | Appointment edit |
| `BOOKING_CANCELLED` | Either cancellation path |
| `USER_PROFILE_UPDATED` | `PATCH /auth/me` — includes a from/to diff |
| `USER_AVATAR_UPDATED` | Avatar change |
| `TWO_FA_ENABLED` | 2FA setup verified |
| `PASSWORD_RESET_BY_ADMIN` | Admin resets a user's password |
| `IMPERSONATION_STARTED` | Ghost mode begins |

Actions are plain strings — no enum constrains them. Follow `NOUN_VERBED` in
`SCREAMING_SNAKE_CASE` when adding one.

### Metadata conventions

Profile updates record a structured diff, with secrets redacted:

```ts
metadata: {
  changes: {
    email:    { from: "old@x.mk", to: "new@x.mk" },
    password: { from: "***", to: "***" }
  }
}
```

Impersonation records the target's identity and business:

```ts
metadata: { targetEmail, targetName, businessId, bizName }
```

## Surfaces

| Endpoint | Scope |
|---|---|
| `GET /api/v1/client/audit-logs` | Filtered to the caller's `businessId` |
| `GET /api/v1/internal/audit-logs` | All entries, with filters |
| `DELETE /api/v1/internal/audit-logs/:id` | **`internalAdmin` only** |

UI: `apps/web/src/components/ActivityLogDrawer.tsx` renders the feed in both portals.

## Code map

| Concern | Location |
|---|---|
| Writer | `apps/api/src/services/audit.service.ts` → `logAudit()` |
| Model | `packages/db/prisma/schema.prisma` → `AuditLog` |
| Client feed | `apps/api/src/routes/client.routes.ts` |
| Internal feed + delete | `apps/api/src/routes/internal.routes.ts` |
| UI | `apps/web/src/components/ActivityLogDrawer.tsx` |

## Edge cases

- **Silent failures.** `logAudit` swallows every error after logging to the console. If
  `targetId` points at a non-user entity the FK rejects the insert and the audit row simply never
  exists. The tradeoff is deliberate: never break a user action to record it.
- **Deletable entries.** An append-only log that an `internalAdmin` can delete is not tamper-proof.
  Acceptable for an operational feed; not sufficient for a compliance audit trail.
- **Ghost-mode actions attribute to the target.** Since the ghost token's `sub` is the target
  user, actions taken during impersonation are logged as *theirs*. The only link back to the
  admin is the preceding `IMPERSONATION_STARTED` row. → [[Impersonation-Ghost-Mode]]
- **Coverage is partial.** Service and staff CRUD, hours changes, and deposit config changes are
  not consistently audited.
- **No retention policy** — entries accumulate indefinitely.

## Gaps

- No `IMPERSONATION_ENDED` event.
- No IP address or user-agent captured.
- Inconsistent coverage across client CRUD endpoints.

## Related

[[Impersonation-Ghost-Mode]] · [[Roles-and-Permissions]] · [[Multi-Tenancy]] · [[Security-Controls]]
