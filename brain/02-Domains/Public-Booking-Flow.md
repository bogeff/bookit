---
title: Public Booking Flow
type: domain
status: active
created: 2026-07-27
updated: 2026-10-20
tags: [booking, api, web, otp]
source:
  - apps/api/src/routes/public.routes.ts
  - apps/api/src/services/booking.service.ts
  - apps/web/src/app/(public)/book/[businessSlug]
related:
  - "[[Availability-Engine]]"
  - "[[Theming-and-Design-Tokens]]"
  - "[[OTP-Verification]]"
  - "[[Deposits-and-Payments]]"
  - "[[Cancellation-and-Penalties]]"
---

# Public Booking Flow

> How an unregistered customer goes from a business's public page to a confirmed appointment.
> No account required — a verified phone number *is* the identity.

## Rules

1. **Only `approved` businesses accept bookings.** Availability and booking creation both 404
   for any other status. (The profile page itself also renders for `pending`, so an owner can
   preview it.)
2. **Trust must be established** before a booking is written — by OTP, by deposit, or by staff
   acting manually. → [[OTP-Verification]]
3. **The booking token is phone-bound.** The JWT issued at OTP-verify carries the phone; the
   create endpoint rejects it if the submitted phone differs.
4. **Banned phones are blocked** at OTP send *and* again at booking create.
5. **Conflict is re-checked inside the transaction** — the slot may have been taken while the
   customer typed their name. Returns `409 SLOT_CONFLICT`.
6. **The service is snapshotted** into the booking, so later price/duration edits never rewrite
   an existing appointment.

## How it works

### Customer journey

```mermaid
sequenceDiagram
    participant C as Customer
    participant W as Web (Next.js)
    participant A as API
    participant S as SMS

    C->>W: Opens /book/[businessSlug]
    W->>A: GET /public/businesses/:slug
    A-->>W: Profile, services, staff, hours, reviews

    C->>W: Picks a service and a date
    W->>A: GET /public/businesses/:slug/availability
    A-->>W: Slots (available true/false)

    C->>W: Picks a slot, enters name + phone
    W->>A: POST /public/otp/send
    A->>S: SMS with 6-digit code
    C->>W: Enters the code
    W->>A: POST /public/otp/verify
    A-->>W: bookingToken (JWT, 15 min TTL)

    W->>A: POST /public/bookings (+ bookingToken)
    A->>A: Verify token, check ban, re-check slot in TX
    A->>S: Confirmation SMS with cancel code
    A-->>W: 201 bookingId + bookingToken
```

### The two creation paths

| | **OTP path** | **Deposit path** |
|---|---|---|
| Endpoint | `POST /public/bookings` | `POST /public/bookings/deposit` |
| Trust signal | Verified phone (JWT) | Money paid |
| Requires `bookingToken` | ✅ | ❌ |
| Service prerequisite | any active service | `noShowDeposit` + `depositType` + `depositValue` set |
| Side effect | reminder queued, SMS sent | same, plus a `Payment` row (`type: deposit`, `status: completed`) |
| Rate limit | 10/hour/IP | 10/hour/IP |

Both converge on `createBooking()` in `apps/api/src/services/booking.service.ts`.

### Inside `createBooking()`

Everything below runs in a single `prisma.$transaction`:

1. **Conflict check** — `slotConflictWhere(staffId, start, end)` finds any active booking whose
   span overlaps. Throws `SLOT_CONFLICT`.
2. **Service lookup** — must exist *and* belong to this business. Throws `SERVICE_NOT_FOUND`.
3. **Staff verification** — must exist, belong to this business, and be active.
   Throws `STAFF_NOT_FOUND`. **This is the cross-tenant guard**: without it a caller could pass
   an arbitrary `staffId` from another business.
4. **Token generation** — `crypto.randomBytes(6).toString("hex")` → the customer's cancel code.
5. **Booking row** — status `confirmed`, with `serviceSnapshot` frozen.
6. **Reminder enqueued** — 24h before start, only if that time is still in the future.
7. **Confirmation SMS** — fire-and-forget; a failed SMS never fails the booking.

### Error mapping

| Thrown | HTTP | Code |
|---|---|---|
| `SLOT_CONFLICT` | 409 | `SLOT_CONFLICT` |
| `STAFF_NOT_FOUND` / `SERVICE_NOT_FOUND` | 404 | same |
| banned phone | 403 | `PHONE_BANNED` |
| online booking switched off | 403 | `ONLINE_BOOKING_DISABLED` |
| start time already passed | 400 | `IN_THE_PAST` |
| start time beyond `MAX_ADVANCE_BOOKING_DAYS` | 400 | `TOO_FAR_AHEAD` |
| bad/expired booking token | 401 | `INVALID_TOKEN` |
| anything else | 500 | `INTERNAL_ERROR` |

The web app surfaces `SLOT_CONFLICT` as a popup telling the customer to pick another time.

### Self-service cancellation

`DELETE /public/bookings/:token` — the token arrives in the confirmation SMS and in the reminder
SMS. No auth needed; the token *is* the credential. Penalty is computed from the time remaining.
→ [[Cancellation-and-Penalties]]

The customer reaches it at **`/cancel/{token}`**, which confirms first and then shows whatever
penalty the API reports — it never computes one
(→ [[ADR-0003-Backend-Only-Business-Logic]]). The page is in the middleware's public paths,
since the visitor arrives from an SMS while signed out. → [[2026-10-20-reminder-queue-worker]]

## Is this business bookable?

Two separate questions, answered together by `checkBookable()` in
`apps/api/src/lib/booking-validation.ts` and used by availability, the OTP booking path and the
deposit path:

| Condition | Response |
|---|---|
| missing, or `status != "approved"` | `404 NOT_FOUND` |
| approved but `isOnlineBookingEnabled == false` | `403 ONLINE_BOOKING_DISABLED` |
| otherwise | bookable |

`status` is **Calendra's** decision that the business may trade; `isOnlineBookingEnabled` is the
**business's own** decision about whether it currently wants online reservations. 403 rather than
404 because the business exists and is refusing — a distinct code the frontend can explain.

> An *unapproved* business reports `NOT_FOUND` whichever way its switch is set. Otherwise the
> switch becomes a probe for businesses that are not public yet.

The public profile still renders for a business with the switch off, showing an explanatory
empty state instead of the service list. That is cosmetic; the API is the boundary.

## Input validation

Enforced by Zod in `apps/api/src/lib/booking-validation.ts`:

| Field | Rule |
|---|---|
| `customerName` | 1–30 chars, letters and spaces only (`\p{L}`, Unicode-aware), not blank |
| `customerPhone` | exactly `07` + 7 digits (MK mobile format) |
| `serviceId`, `staffId` | UUID |
| `startTime` | ISO datetime |

The phone is normalised to E.164 (`+389…`) via `normalizePhone()` before any lookup or write.

## Code map

| Concern | Location |
|---|---|
| Public endpoints | `apps/api/src/routes/public.routes.ts` |
| Booking creation | `apps/api/src/services/booking.service.ts` → `createBooking()` |
| Self-cancel | same file → `cancelBookingByToken()` |
| Validation schemas | `apps/api/src/lib/booking-validation.ts` |
| Booking pages | `apps/web/src/app/(public)/book/[businessSlug]/` |
| Slot picker UI | `.../slots/SlotPicker.tsx` |
| Page shell, header, footer | `apps/web/src/components/book/BookingChrome.tsx` |
| Business identity card | `apps/web/src/components/book/BusinessProfile.tsx` (`full` / `compact`) |
| Step rail | `apps/web/src/components/book/BookingSteps.tsx` |
| OTP boxes | `apps/web/src/components/book/CodeInput.tsx` |
| Buttons, fields, cards, empty states | `apps/web/src/components/book/ui.tsx` |
| MK/EN/SQ dates | `apps/web/src/components/book/dates.ts` |
| Slot chips | `packages/ui/src/TimeSlotGrid.tsx` (sole consumer: `SlotPicker`) |
| Rate limiters | `apps/api/src/middleware/rate-limit.middleware.ts` |

## The customer-facing UI

The flow is three routes, and the step rail is driven by the route rather than by component state:

| Step | Route | Shows |
|---|---|---|
| 1 | `/book/[slug]` | Full business profile, then the service list; a staff picker appears only when a service has more than one publicly-visible staff member |
| 2 | `/book/[slug]/slots/[serviceId]` | Compact profile, month calendar, slot grid |
| 3 | `/book/[slug]/confirm` | Compact profile, booking summary, then details → OTP → confirmation (or details → deposit → confirmation) |

All three render inside `BookingShell`, which carries the `book` theme scope — dark by default,
with its own remembered choice, independent of the homepage. → [[Theming-and-Design-Tokens]]

A service is listed only if it has at least one `staffService`. The whole flow is replaced by an
empty state when the business has no hours, no staff, or an `activeClosure`.

## Edge cases

- **Registered customer** — if a `User` exists with the submitted phone, the booking is linked
  via `userId`, so it appears in `/user/bookings`. The flow is otherwise identical.
- **`isOnlineBookingEnabled`** — hides the business from the homepage listing *and* refuses
  availability and booking with `403 ONLINE_BOOKING_DISABLED`. Until 2026-10-20 it only did the
  first, so a direct link still booked. See "Is this business bookable?" above.
- **Deposit rounding** — there is one calculation now, `calculateDeposit()` fed by
  `resolveDepositConfig()`, used by the endpoint *and* the booking page's deposit chip.
  → [[Deposits-and-Payments]], [[ADR-0008-Deposit-Configuration-Precedence]]
- **Onboarding trigger** — a first public booking can complete a business's onboarding, so
  `checkAndNotifyOnboardingComplete()` fires (idempotent, non-blocking). → [[Onboarding]]

## Related

[[Availability-Engine]] · [[OTP-Verification]] · [[Deposits-and-Payments]] · [[Manual-Booking-and-Rescheduling]] · [[Notifications]] · [[Theming-and-Design-Tokens]] · [[2026-10-20-night-shift-booking-flow]]
