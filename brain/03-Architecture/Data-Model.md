---
title: Data Model
type: architecture
status: active
created: 2026-07-27
updated: 2026-10-20
tags: [db, tenancy]
source:
  - packages/db/prisma/schema.prisma
related:
  - "[[Domain-Map]]"
  - "[[Multi-Tenancy]]"
  - "[[Monorepo-Layout]]"
---

# Data Model

> PostgreSQL via Prisma. 27 models. Every primary key is a UUID; every column is `snake_case` in
> the database and `camelCase` in TypeScript via `@map`.

## Conventions

1. **UUID primary keys** — `@default(uuid())`. No sequential integers in URLs, ever.
2. **`snake_case` ↔ `camelCase`** — `@map` on columns, `@@map` on tables.
3. **Money is `Decimal(10,2)`** — never a float. Converted to `Number` in the service layer.
4. **Times of day are `String` `"HH:MM"`**, stored as **MK local wall-clock**.
   Timestamps are `DateTime` in **UTC**. → [[Timezone-and-Localization]]
5. **Soft deletion** — `isActive` flags rather than row deletion, so history survives.
6. **Singletons use a fixed id** — `@id @default("singleton")` for `PlatformConfig` and
   `HomepageConfig`.

## Enums

| Enum | Values |
|---|---|
| `Role` | `internalAdmin`, `internalManager`, `clientAdmin`, `clientManager`, `user` |
| `BusinessStatus` | `pending`, `approved`, `suspended` |
| `BookingStatus` | `pending`, `confirmed`, `cancelled`, `no_show`, `completed` |
| `CancellationInitiator` | `customer`, `business` |
| `DepositMode` | `fixed`, `percentage` |
| `PaymentType` | `deposit`, `penalty` |
| `PaymentStatus` | `pending`, `completed`, `failed`, `refunded` |
| `NotificationChannel` | `sms`, `email` |
| `DayOfWeek` | `MONDAY`…`SUNDAY` |

> `BookingStatus.no_show` and `.completed` are **never set** by any code path.
> `PaymentType.penalty` and `PaymentStatus.refunded` are likewise unused.

## Model groups

### Users & auth
| Model | Notes |
|---|---|
| `User` | Unique `email` and `phone` (E.164). Holds `twoFactorSecret`, `onboardingCompletedAt` |
| `BannedPhone` / `BannedEmail` | PK is the phone/email itself |
| `RefreshToken` | Unique token, `expiresAt`, `revokedAt` — enables real revocation |
| `OtpCode` | bcrypt `codeHash`, `used` flag, indexed by phone |
| `TrustedDevice` | Stores **SHA-256 of** the cookie token, never the token |
| `PasswordResetToken` | Same pattern: **SHA-256 of** the emailed token. One hour, single use via `usedAt`. A used row is kept rather than deleted, so a stale link reports "already used" instead of "invalid" → [[Authentication-and-2FA]] |
| `PlatformConfig` | Singleton — `twoFaTrustDays` (default 14) |

### Businesses & staff
| Model | Notes |
|---|---|
| `Business` | Unique `slug`. MK identifiers `ebms`/`edbs`. Flags: `isFeatured`, `isOnlineBookingEnabled`, `allowDoubleBooking` |
| `StaffMember` | **Nullable `userId`** — staff need not have accounts |
| `Service` | `durationMinutes` (0 = custom slots), `price`, per-service deposit fields |
| `StaffService` | Join table, composite PK `(staffId, serviceId)` |

### Scheduling
| Model | Grain |
|---|---|
| `BusinessHours` | Unique `(businessId, dayOfWeek)`, `"HH:MM"` local |
| `BusinessBreak` | Recurring range, applies to all staff |
| `BusinessClosure` | `date` + optional `endDate` for an inclusive range |
| `StaffScheduleOverride` | Unique `(staffId, date)`; null times = staff off |

### Bookings
`Booking` is the hub of the schema.

| Field | Why it matters |
|---|---|
| `serviceSnapshot` | **JSON freeze** of name/price/duration at booking time — later service edits never rewrite history. `{ name: string, price: number, durationMinutes: number }`. **Written only by `makeServiceSnapshot()` and read only by `readServiceSnapshot()`** (`@bookit/utils`); nothing in the database enforces the shape, and when the two write paths disagreed about `price` it cost real money → [[2026-10-20-unify-deposit-and-snapshot]]. Rows written before 2026-10-20 may hold `price` as a **string**; the reader parses both and nothing is backfilled |
| `bookingToken` | Unique; the customer's self-cancel credential |
| `recurringGroupId` | Ties a series together (the API stores it; the frontend generates the series) |
| `customerPhone` / `customerName` | Always present — unregistered customers have no `User` |
| `userId` | Nullable — set when a `User` with that phone exists |
| `penaltyAmount`, `cancelledAt`, `cancellationInitiator` | Cancellation record |

Indexed on `(businessId, startTime)`, `(staffId, startTime)`, `customerPhone`,
`recurringGroupId`, and `status`.

### Payments & balances
| Model | Status |
|---|---|
| `DepositConfig` | One per business. `deadlineHours` is **unenforced** |
| `Payment` | **Unique `bookingId`** — at most one payment per booking |
| `BusinessBalance` | Created at registration, **never updated** — inert |
| `PayoutLog` | **Legacy**, superseded by `Payout` |
| `Payout` | Current: period, deposits, fee, `amountSent`, status |

### Subscriptions
`SubscriptionModel` (the catalogue) → `Subscription` (one per business, unique `businessId`).
`monthlyFee` is snapshotted from the model. → [[Subscriptions-and-Payouts]]

### Notifications
| Model | Notes |
|---|---|
| `AdminNotification` | `targetAudience` + `targetType` + `targetBusinessId` drive visibility; `messageKey`/`messageParams` carry i18n |
| `NotificationRead` | Composite PK `(notificationId, userId)` |
| `NotificationLog` | Every SMS/email attempt with status and error. **Write-only** — the single reference in the repo is the `create` in `notification.service.ts`, and nothing reads it. `payload` is **nullable and never written** since 2026-11-28; it held the rendered body and vars, which made the table a plaintext store for OTP codes and cancel tokens → FIX-37. `@@index([recipient])` has no query behind it |
| `NotificationPreference` | Unique per user. **Corrected 2026-11-28:** this note said "unused by any send path", which is no longer true — `skipReason()` in `reminder.service.ts` reads `reminderSms` and skips an opted-out customer. The other five flags are still unread |
| `ReminderQueue` | Indexed `(sendAt, sentAt)`. **Corrected 2026-11-28:** this note said "no worker drains it"; `drainReminderQueue()` has existed since the reminder worker shipped on 2026-10-20. `sentAt` is **overloaded** — it is both the concurrency claim and the delivery record, which is why a failed send is unrecoverable → FIX-36 |

### Modules, customers & the dental chart
*Added 2026-12-01 — schema only, nothing reads these yet.*
→ [[ADR-0013-Modules-Are-The-Unit-Of-Sale]], [[Dental-Chart-Specification]], [[2026-12-01-dental-chart-foundation]]

| Model | Notes |
|---|---|
| `BusinessModule` | Composite PK `(businessId, moduleKey)`. The per-business **grant only** — the module catalogue is code in `packages/config`, because a module's key, granted feature keys and owned tables are referenced from source. **Reservations is the base and is never stored here.** A revoked module sets `disabledAt`; the row is never deleted, so the record of *when* it was on survives alongside the data written then |
| `Customer` | `@@unique([businessId, phone])` on the normalised E.164 phone — the natural key. Per business, **not global**: a patient record at a clinic must never surface at a salon. `erasedAt` and nullable `notes` serve [[ADR-0011-Erasure-Is-Anonymisation-In-Place]] |
| `Patient` | The subject of care, under `Customer` (the contact and payer) — one phone legitimately means several people. `dateOfBirth` because the chart header shows age. **No cascade from `Customer`**, so a customer with clinical records cannot be hard-deleted |
| `ToothEvent` | **Append-only; tooth state is a fold, never a column.** Two axes — `eventType` (what) and `state` (`finding`/`planned`/`done_here`/`pre_existing`/`resolved`) — and two dates, `performedAt` (clinical) and `recordedAt` (entry), which is what makes time-travel mean *what did we know then*. `toothCode` is the FDI code itself, never an index. `supersededById` is a 1:1 self-relation: corrections supersede, never edit. `detail` is clinical JSON and **must never hold personal data** (ADR-0011 §9) |

> ⚠️ Migration `20261201000000` is **hand-written and unverified** — no database or Docker was
> reachable when it was authored. **FIX-39, P1**: verify or regenerate it before applying.

### Other
| Model | Notes |
|---|---|
| `Review` | Unique `bookingId`, `expiresAt` (7-day window), `isHidden` for moderation |
| `AuditLog` | `actorId`/`targetId` FKs to users; nullable `businessId` distinguishes platform vs tenant actions |
| `HomepageConfig` | Singleton — `showPricing`, `showSearchAndBusinesses`, `maxBusinessesShown` |

## Relationship map

```mermaid
erDiagram
    User ||--o{ Business : "owns"
    User ||--o{ RefreshToken : has
    User ||--o{ TrustedDevice : has
    User ||--o{ PasswordResetToken : has
    User ||--o{ StaffMember : "may be"
    Business ||--o{ StaffMember : employs
    Business ||--o{ Service : offers
    Business ||--o{ BusinessHours : has
    Business ||--o{ BusinessBreak : has
    Business ||--o{ BusinessClosure : has
    Business ||--|| DepositConfig : has
    Business ||--|| BusinessBalance : has
    Business ||--|| Subscription : has
    Business ||--o{ Payout : receives
    Business ||--o{ Booking : hosts
    Business ||--o{ Review : receives
    SubscriptionModel ||--o{ Subscription : instantiates
    StaffMember ||--o{ StaffScheduleOverride : has
    StaffMember }o--o{ Service : "qualified for"
    StaffMember ||--o{ Booking : serves
    Service ||--o{ Booking : "booked as"
    Booking ||--o| Payment : has
    Booking ||--o| Review : receives
    Booking ||--o{ ReminderQueue : schedules
    AdminNotification ||--o{ NotificationRead : "read by"
```

## Cascade behaviour

`onDelete: Cascade` is set on the *configuration* relations — deleting a `Business` removes its
staff, services, hours, breaks, and closures. Deleting a `User` removes their refresh tokens,
trusted devices, and notification preferences.

**Bookings do not cascade.** `Booking → Business`, `→ StaffMember`, and `→ Service` have no
cascade rule, so a business with bookings cannot be hard-deleted. That is intentional: financial
and appointment history must survive. In practice deletion is soft everywhere.

## Migrations

```bash
pnpm db:migrate    # apply
pnpm db:studio     # browse
```

Seeds: `packages/db/prisma/seed.ts` (general) and `seed-pricing.ts` (subscription models).

## Related

[[Domain-Map]] · [[Multi-Tenancy]] · [[Timezone-and-Localization]] · [[Monorepo-Layout]]
