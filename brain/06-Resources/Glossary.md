---
title: Glossary
type: resource
status: active
created: 2026-07-27
updated: 2026-07-27
tags: [reference, convention]
source:
  - packages/types/src/index.ts
  - packages/db/prisma/schema.prisma
related: ["[[Domain-Map]]", "[[Data-Model]]"]
---

# Glossary

Domain vocabulary for Calendra. When a term has a precise meaning in this codebase, it is here.

## Product & naming

| Term | Meaning |
|---|---|
| **Calendra** | The product name |
| **BookIt** | The original name. Still the repo folder (`bookit-project`) and the npm scope (`@bookit/*`). Expect both names in code |
| **Client** | A **business** using Calendra (salon, clinic) — *not* the frontend, and not the end customer |
| **Customer** | The person booking an appointment |
| **Internal** | Calendra's own staff — the platform operator |
| **Tenant** | One business and all its scoped data |
| **Portal** | A role-specific area of the web app: client portal (`/client`), internal portal (`/internal`) |

> ⚠️ "Client" is the most confusable term in this project. In Calendra it always means
> *the business*, never the browser and never the customer.

## Roles

| Role | Who |
|---|---|
| `internalAdmin` | Calendra operator, full access |
| `internalManager` | Calendra operator, restricted (no impersonation, no audit deletion, no platform config) |
| `clientAdmin` | Business owner |
| `clientManager` | Business staff — schedule only, no finance |
| `user` | Registered customer |

→ [[Roles-and-Permissions]]

## Booking

| Term | Meaning |
|---|---|
| **Slot** | A candidate appointment start time on the availability grid |
| **Fit-check** | The rule that a service's *entire* duration must fit before the next blocker → [[ADR-0001-Slot-Fit-Check]] |
| **Granularity / slot interval** | The grid step — the shortest active service's duration → [[ADR-0002-Slot-Granularity]] |
| **Blocker** | Anything preventing a slot: an existing booking, a break, or closing time |
| **Half-open interval** | `[start, end)` — back-to-back bookings touch but do not conflict |
| **Service snapshot** | The JSON freeze of name/price/duration stored on a booking |
| **Booking token** | Two different things — ⑴ the hex code in the confirmation SMS used to self-cancel, ⑵ the 15-minute JWT issued after OTP verification. Context distinguishes them |
| **OTP bypass** | The three cases where phone verification is skipped → [[OTP-Verification]] |
| **Double-booking** | Two bookings overlapping for one staff member. Refused unless `allowDoubleBooking` is set — and never on the public path |
| **Recurring group** | A set of bookings sharing `recurringGroupId`. The frontend generates the series |

## Money

| Term | Meaning |
|---|---|
| **Deposit** | Up-front payment; also an OTP bypass signal |
| **Penalty** | Amount owed for a late cancellation. Recorded, **not charged** |
| **Free window** | > 24h before the appointment — cancel at no cost |
| **Late window** | 12–24h — 50% of the service price |
| **No-show window** | < 12h — full price |
| **Payout** | Money wired to a business: deposits collected minus the subscription fee |
| **Deposit summary** | The reconciliation figures for a payout period |
| **MKD** | Macedonian denar — the only currency |

→ [[Cancellation-and-Penalties]] · [[Deposits-and-Payments]]

## Macedonian specifics

| Term | Meaning |
|---|---|
| **EMBS** (`ebms`) | Company registration number — exactly **7 digits**. *(Note: the schema field is spelled `ebms`)* |
| **EDBS** (`edbs`) | Tax number — exactly **13 digits** |
| **E.164** | International phone format. MK mobiles are `+389` + 8 digits |
| **`07XXXXXXX`** | The local mobile format users type — 9 digits starting `07`. Normalised to E.164 before storage |
| **`Europe/Skopje`** | The only timezone. CET (UTC+1) winter, CEST (UTC+2) summer |
| **mk / en / sq** | Macedonian, English, Albanian — the three supported languages |

→ [[Timezone-and-Localization]]

## Platform

| Term | Meaning |
|---|---|
| **Ghost mode** | Impersonation — an admin acting as a client user via a second cookie → [[Impersonation-Ghost-Mode]] |
| **Onboarding** | The six-criterion setup checklist → [[Onboarding]] |
| **SLA breach** | A business that has not completed onboarding within 48h |
| **Bell notification** | The in-app notification dropdown |
| **Audit log** | The who-did-what record → [[Audit-Logging]] |
| **Tenant guard** | Middleware requiring `businessId` on the token → [[Multi-Tenancy]] |
| **Subscription model** | A pricing plan template; a *subscription* is one business's instance |
| **Casys** | The Macedonian payment processor. Abstracted; **not integrated** |

## Technical

| Term | Meaning |
|---|---|
| **BFF proxy** | The Next.js `/api/*` route handlers that hold cookies and forward to Express |
| **Response envelope** | `{ success: true, data }` or `{ success: false, error }` |
| **Soft delete** | Setting `isActive: false` instead of deleting a row |
| **Singleton model** | A table with one row keyed `"singleton"` (`PlatformConfig`, `HomepageConfig`) |
| **Trusted device** | A device that skips 2FA for `twoFaTrustDays` (default 14) |
| **Tagged union** | The `{ kind: "..." }` result pattern used by services so routes map outcomes to HTTP without re-querying |

## Status values

**`BusinessStatus`** — `pending` · `approved` · `suspended`

**`BookingStatus`** — `pending` · `confirmed` · `cancelled` · `no_show`* · `completed`*

**`PaymentStatus`** — `pending` · `completed` · `failed`* · `refunded`*

**`Subscription.status`** (a plain string, not an enum) — `active` · `trial` · `cancelled`

*\* declared in the schema but never set by any code path.*

## Related

[[Domain-Map]] · [[Data-Model]] · [[Roles-and-Permissions]]
