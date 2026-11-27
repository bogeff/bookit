---
title: Business Registration Lifecycle
type: domain
status: active
created: 2026-07-27
updated: 2026-07-27
tags: [onboarding, tenancy, api, subscriptions]
source:
  - apps/api/src/routes/registration.routes.ts
  - apps/api/src/routes/internal.routes.ts
related:
  - "[[Onboarding]]"
  - "[[Multi-Tenancy]]"
  - "[[Subscriptions-and-Payouts]]"
---

# Business Registration Lifecycle

> How a salon becomes a paying tenant: self-service application → admin review → live.

## Rules

1. **Registration is public and unauthenticated.** Rate-limited to 5 per IP per day.
2. **One transaction creates three rows** — `User` (role `clientAdmin`), `Business`
   (status `pending`), and an empty `BusinessBalance`.
3. **Pending businesses cannot operate.** No `businessId` is issued at login until approval, so
   `tenantGuard` blocks the entire client portal. → [[Multi-Tenancy]]
4. **Approval verifies the owner.** `User.isVerified` flips to `true`.
5. **MK company identifiers are format-validated** — EMBS exactly 7 digits, EDBS exactly 13.
6. **Every status change is audited.**

## States

```mermaid
stateDiagram-v2
    [*] --> pending: POST /api/v1/registrations
    pending --> approved: PATCH /internal/registrations/:id
    pending --> suspended: rejected by admin
    approved --> suspended: policy violation
    suspended --> approved: reinstated

    note right of pending
      Owner can log in.
      No businessId in JWT →
      client portal blocked.
      Public page renders (preview).
    end note

    note right of approved
      Full portal access.
      Listed publicly.
      Accepts bookings.
    end note
```

`BusinessStatus` = `pending | approved | suspended`. There is no separate "rejected" state —
rejection is recorded as `suspended`.

## How it works

### Registration — `POST /api/v1/registrations`

```mermaid
flowchart TD
    A[Submit form] --> B[Zod validation]
    B --> C["normalizePhone → isValidMKPhone"]
    C --> D{Email or phone already used?}
    D -- yes --> E[409 ALREADY_EXISTS]
    D -- no --> F{Phone banned?}
    F -- yes --> G[403 PHONE_BANNED]
    F -- no --> H["generateBusinessSlug(name)"]
    H --> I["bcrypt.hash(password, 10)"]
    I --> J[TRANSACTION]
    J --> K[Create User role=clientAdmin]
    K --> L[Create Business status=pending]
    L --> M[Create BusinessBalance 0]
    M --> N{Plan selected?}
    N -- yes --> O[Create Subscription trial or active]
    N -- no --> P[COMMIT]
    O --> P
    P --> Q[Fire 4 async side effects]
```

**The four side effects** run through `Promise.allSettled` — none can fail the registration:

1. Confirmation email to the owner
2. Alert email to the platform admin
3. In-app `ONBOARDING_REMINDER` for the business
4. In-app `REGISTRATION` notification for internal admins

### Validation

| Field | Rule |
|---|---|
| `firstName`, `lastName` | 1–100 chars |
| `email` | valid email, unique across users |
| `phone` | `07` + 7 digits → normalised to `+389…`, unique |
| `password` | 8–128 chars → bcrypt cost 10 |
| `businessName` | 1–200 chars |
| `ebms` | exactly 7 digits (MK company registration number) |
| `edbs` | exactly 13 digits (MK tax number) |
| `businessPhone` | `07` + 7 digits, optional |
| `website`, `mapsUrl` | valid URL or empty |
| `logoUrl` | valid URL, optional — uploaded before submit |

### Slug generation

`generateBusinessSlug()` in `packages/utils/src/slug.ts`:

```
"Салон Марта" → slugify → "" → + "-" + Date.now().toString(36)
"Salon Marta" → "salon-marta-lz4k2p"
```

`slugify` strips everything outside `[a-z0-9\s-]`, so **Cyrillic names reduce to an empty base**
and the slug becomes just the timestamp suffix. Functional but unfriendly — see Gaps.

### Approval — `PATCH /api/v1/internal/registrations/:id`

Body: `{ status: "approved" | "suspended", reason?: string }`

1. Update `Business.status`.
2. If `approved`, set `User.isVerified = true` on the owner.
3. Audit as `BUSINESS_APPROVED` or `BUSINESS_SUSPENDED`, with previous status and reason in
   metadata.

Available to both internal roles.

### Admin-created businesses

`POST /api/v1/internal/businesses` lets an admin create a business directly — used for
onboarding a client over the phone. Same shape, admin-controlled status.

## Code map

| Concern | Location |
|---|---|
| Public registration | `apps/api/src/routes/registration.routes.ts` |
| Approve / suspend | `apps/api/src/routes/internal.routes.ts` → `PATCH /registrations/:id` |
| Admin create | same → `POST /businesses` |
| Slug | `packages/utils/src/slug.ts` |
| Rate limit | `apps/api/src/middleware/rate-limit.middleware.ts` → `registrationLimiter` |
| Emails | `apps/api/src/services/email.service.ts` |
| Signup UI | `apps/web/src/app/(public)/signup/SignupForm.tsx` |
| Review UI | `apps/web/src/app/(internal)/internal/registrations/[id]/` |

## Edge cases

- **Pending businesses render publicly.** `GET /public/businesses/:slug` accepts both `approved`
  and `pending` so an owner can preview their page — but availability and booking creation both
  require `approved`.
- **Logo upload precedes account creation**, which is why `POST /public/upload/logo` is
  unauthenticated (and rate-limited). → [[Security-Controls]]
- **Suspension does not cancel bookings.** Existing appointments remain; the business simply
  stops accepting new ones and disappears from search.
- **No email verification.** `isVerified` tracks *admin approval*, not a confirmed email address.
- **Trial dates come from the plan** — `trialDays > 0` → status `trial`, `trialEndDate` set, and
  `nextBillingDate` equal to the trial end. → [[Subscriptions-and-Payouts]]

## Gaps

- Cyrillic business names produce slugs with no readable stem (transliteration would fix it).
- No re-application flow for a suspended business.
- Suspension reason is stored only in the audit metadata, not on the business row.

## Related

[[Onboarding]] · [[Multi-Tenancy]] · [[Subscriptions-and-Payouts]] · [[Audit-Logging]] · [[Notifications]]
