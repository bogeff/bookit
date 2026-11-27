---
title: Domain Map
type: domain
status: active
created: 2026-07-27
updated: 2026-07-27
tags: [moc, booking, tenancy, overview]
source:
  - packages/db/prisma/schema.prisma
  - apps/api/src/routes
related: ["[[Overview]]", "[[Data-Model]]", "[[System-Architecture]]"]
---

# Domain Map

> How every business concept in Calendra fits together. Start here before diving into a
> specific domain note.

## The three audiences

Calendra serves three distinct groups, and nearly every rule in the system traces back to which
one is acting.

| Audience | Roles | Entry point | Portal |
|---|---|---|---|
| **Platform operator** | `internalAdmin`, `internalManager` | `/api/v1/internal` | `/internal/*` |
| **Business (tenant)** | `clientAdmin`, `clientManager` | `/api/v1/client` | `/client/*` |
| **Customer** | `user`, or no account at all | `/api/v1/public` | `/book/[slug]` |

Detail: [[Roles-and-Permissions]] · [[Multi-Tenancy]]

## The central entity graph

```mermaid
erDiagram
    User ||--o{ Business : owns
    User ||--o{ StaffMember : "may link to"
    Business ||--o{ StaffMember : employs
    Business ||--o{ Service : offers
    Business ||--o{ BusinessHours : "opens during"
    Business ||--o{ BusinessBreak : pauses
    Business ||--o{ BusinessClosure : closes
    Business ||--|| DepositConfig : configures
    Business ||--|| Subscription : pays
    StaffMember ||--o{ StaffScheduleOverride : "deviates via"
    StaffMember }o--o{ Service : "is qualified for"
    Booking }o--|| Business : "belongs to"
    Booking }o--|| StaffMember : "assigned to"
    Booking }o--|| Service : "is for"
    Booking ||--o| Payment : "may have"
    Booking ||--o| Review : "may receive"
    Booking ||--o{ ReminderQueue : schedules
```

**`Booking` is the hub.** Almost every business rule either produces one, protects one, or bills
against one. Full schema: [[Data-Model]].

## The core loop

```mermaid
flowchart TD
    subgraph Setup["1 · Business setup"]
        R[Owner registers] --> A[Admin approves]
        A --> S[Adds services, staff, hours]
    end
    subgraph Book["2 · Customer books"]
        S --> AV[Availability computed]
        AV --> PICK[Customer picks slot]
        PICK --> OTP{Trust established?}
        OTP -->|OTP verified| BK[Booking confirmed]
        OTP -->|Deposit paid| BK
        OTP -->|Staff adds manually| BK
    end
    subgraph After["3 · Lifecycle"]
        BK --> REM[Reminder queued]
        BK --> CX{Cancelled?}
        CX -->|yes| PEN[Penalty by time window]
        CX -->|no| DONE[Appointment happens]
        DONE --> REV[Review window opens]
    end
    subgraph Money["4 · Settlement"]
        PEN --> PAY[Deposits vs subscription fee]
        DONE --> PAY
        PAY --> OUT[Manual payout to business]
    end
```

## Domain index

### Access & identity
| Note | Covers |
|---|---|
| [[Roles-and-Permissions]] | Five roles, the hierarchy, what each may do |
| [[Multi-Tenancy]] | `businessId` scoping and cross-tenant defence |
| [[Authentication-and-2FA]] | JWTs, refresh rotation, TOTP, trusted devices |
| [[Impersonation-Ghost-Mode]] | Admin "log in as" with mandatory audit |

### Booking engine ⭐
| Note | Covers |
|---|---|
| [[Availability-Engine]] | How free slots are computed |
| [[Public-Booking-Flow]] | The customer journey end-to-end |
| [[OTP-Verification]] | Phone trust and the three bypass cases |
| [[Manual-Booking-and-Rescheduling]] | Staff-side create/edit and conflict rules |
| [[Cancellation-and-Penalties]] | Who pays what, when |

### Business lifecycle
| Note | Covers |
|---|---|
| [[Business-Registration-Lifecycle]] | pending → approved → suspended |
| [[Onboarding]] | Six completion criteria, SLA watcher |
| [[Services-and-Staff]] | Catalogue, assignment, schedule overrides |

### Money & platform
| Note | Covers |
|---|---|
| [[Deposits-and-Payments]] | Deposit modes, Casys abstraction |
| [[Subscriptions-and-Payouts]] | Plans, trials, reconciliation |
| [[Analytics]] | Revenue rollups and trend maths |
| [[Notifications]] | SMS, email, in-app bell |
| [[Audit-Logging]] | Who did what |
| [[Reviews]] | Ratings and moderation |

## Cross-cutting invariants

These hold across every domain. Violating one is a bug, not a variation.

1. **Tenant scope** — every client query filters by `businessId` from the JWT.
2. **Server-authoritative money** — the frontend displays; it never computes. [[ADR-0003-Backend-Only-Business-Logic]]
3. **Snapshot at booking time** — `Booking.serviceSnapshot` freezes name/price/duration, so
   later edits to a `Service` never rewrite history.
4. **Slots are half-open `[start, end)`** — back-to-back bookings touch but never conflict.
5. **E.164 phones** — normalised via `normalizePhone()` before any storage or lookup.
6. **UUIDs everywhere** — no sequential IDs in URLs.
7. **Soft cancellation** — bookings are marked `cancelled`, never deleted; history survives.
