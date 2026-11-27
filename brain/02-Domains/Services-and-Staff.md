---
title: Services and Staff
type: domain
status: active
created: 2026-07-27
updated: 2026-10-20
tags: [booking, tenancy, api, db]
source:
  - apps/api/src/routes/client.routes.ts
  - packages/db/prisma/schema.prisma
related:
  - "[[Availability-Engine]]"
  - "[[Multi-Tenancy]]"
  - "[[Deposits-and-Payments]]"
---

# Services and Staff

> The catalogue a business sells and the people who deliver it. Together they define what
> [[Availability-Engine]] has to work with.

## Rules

1. **`clientAdmin` manages both.** `clientManager` may read but not modify.
2. **Deletion is soft** — services and staff are deactivated (`isActive: false`), never removed,
   so historical bookings keep their references.
3. **Staff need not have accounts.** `StaffMember.userId` is nullable — a stylist can exist as a
   schedulable resource with no login.
4. **Bookings snapshot the service.** Editing a price or duration never rewrites an existing
   appointment.
5. **Everything is tenant-scoped** by `businessId`. → [[Multi-Tenancy]]

## Services

### The model

| Field | Notes |
|---|---|
| `name`, `description` | Display |
| `durationMinutes` | Drives slot length. **`0` means "custom slots"** — excluded from granularity maths |
| `customSlots` | JSON, for services that do not fit a fixed duration |
| `price` | `Decimal(10,2)`, MKD |
| `sortOrder` | Display order; reorderable via `PUT /client/services/reorder` |
| `isActive` | Soft-delete flag |
| `noShowDeposit` | Whether this service requires a deposit to book |
| `depositType` | `fixed` \| `percentage` |
| `depositValue` | Amount or percent — see [[Deposits-and-Payments]] |

### Endpoints

| Method | Path | Role |
|---|---|---|
| `GET` | `/client/services` | both |
| `GET` | `/client/services/:id` | both |
| `POST` | `/client/services` | `clientAdmin` |
| `PATCH` | `/client/services/:id` | `clientAdmin` |
| `DELETE` | `/client/services/:id` | `clientAdmin` (soft) |
| `PUT` | `/client/services/reorder` | `clientAdmin` |

### Why duration matters twice

A service's `durationMinutes` plays two distinct roles:

1. **Its own length** — how long a booking of it runs.
2. **A candidate for the grid step** — the *shortest* active service in the business sets the
   granularity for *every* service's slot grid. → [[ADR-0002-Slot-Granularity]]

So adding a 15-minute service changes the slot grid for all other services too. This is
intentional (it surfaces more valid placements) but surprising if you do not know it.

## Staff

### The model

| Field | Notes |
|---|---|
| `userId` | **Nullable** — links to a `User` when the staff member can log in |
| `firstName`, `lastName`, `phone`, `photoUrl` | Profile |
| `isActive` | Soft-delete; inactive staff are excluded from availability |
| `showOnPublicProfile` | Whether they appear on the public booking page |

`isActive` and `showOnPublicProfile` are independent: a staff member can be bookable internally
while hidden from the public page.

### Endpoints

| Method | Path | Role |
|---|---|---|
| `GET` | `/client/staff`, `/client/staff/:id` | both |
| `POST` / `PATCH` / `DELETE` | `/client/staff`, `/client/staff/:id` | `clientAdmin` |
| `GET` | `/client/staff/:id/schedule` | both |
| `PUT` | `/client/staff/:id/schedule` | `clientAdmin` |

### Staff ↔ service assignment

`StaffService` is a join table with a composite key `(staffId, serviceId)` — which staff are
qualified for which services.

**This table is load-bearing as of 2026-10-20.** [[Availability-Engine]] filters the staff query
on `staffServices: { some: { serviceId } }`, so only qualified staff are offered for a service.
Previously it was ignored and every active staff member was offered for everything.

> ⚠️ **A service with no `StaffService` rows has no availability at all.** That is deliberate
> and consistent with the public profile, which already hides such a service — but it means an
> unassigned service is silently unbookable rather than bookable by anyone.
> `POST /client/services` auto-enrols every active staff member when no `staffIds` are supplied,
> so the empty case should be rare. → [[2026-10-20-availability-window-and-timezone]]

## Scheduling layers

Four layers combine to define when a booking can be placed:

```mermaid
flowchart TD
    A["BusinessHours — per weekday, HH:MM local"] --> E[Effective window]
    B["StaffScheduleOverride — per staff, per date"] -->|overrides A| E
    C["BusinessBreak — recurring, e.g. lunch"] -->|blocks| E
    D["BusinessClosure — single day or range"] -->|cancels the day| E
    E --> F[Candidate slots]
```

| Model | Grain | Effect |
|---|---|---|
| `BusinessHours` | per weekday, unique per `(businessId, dayOfWeek)` | Base open window |
| `StaffScheduleOverride` | per staff, per date, unique per `(staffId, date)` | Replaces the window for that person that day. `openTime: null` = off |
| `BusinessBreak` | per business, recurring `HH:MM` range | Blocks everyone |
| `BusinessClosure` | per business, a date or an inclusive range | Whole day unavailable |

All times are stored as **MK local wall-clock strings** and converted per-date to UTC.
→ [[Timezone-and-Localization]]

## Code map

| Concern | Location |
|---|---|
| Service CRUD | `apps/api/src/routes/client.routes.ts` |
| Staff CRUD + schedule | same |
| Hours | same → `GET/PUT /client/business/hours` |
| Closures | same → `/client/business/closures` |
| Schema | `packages/db/prisma/schema.prisma` |
| Service form UI | `apps/web/src/app/(client)/client/services/ServiceForm.tsx` |
| Staff form UI | `apps/web/src/app/(client)/client/staff/StaffForm.tsx` |
| Overrides UI | `apps/web/src/app/(client)/client/staff/[id]/ScheduleOverrides.tsx` |

## Edge cases

- **Deleting a staff member with future bookings** — the soft delete leaves those bookings
  pointing at an inactive staff member. They still appear in the schedule.
- **A business with no active staff** cannot take bookings: availability returns `[]` and manual
  add returns `400 NO_STAFF`.
- **`durationMinutes = 0`** services are excluded from the granularity calculation and, because
  `generateSlots` returns `[]` for a non-positive duration, produce no slots of their own.
- **Closures can be imported from iCal** — `POST /client/business/calendar-sync` fetches a
  calendar URL (SSRF-guarded) and creates closures from future `VEVENT` entries.
  → [[Security-Controls]]

## Related

[[Availability-Engine]] · [[Deposits-and-Payments]] · [[Multi-Tenancy]] · [[Timezone-and-Localization]]
