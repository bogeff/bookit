---
title: Reviews
type: domain
status: active
created: 2026-07-27
updated: 2026-07-27
tags: [reviews, api, known-gap]
source:
  - packages/db/prisma/schema.prisma
  - apps/api/src/routes/public.routes.ts
related:
  - "[[Public-Booking-Flow]]"
  - "[[Multi-Tenancy]]"
---

# Reviews

> Customer ratings tied to a completed booking, displayed on the public business page.

> ⚠️ **Status: read-only.** The model, the public display, and the average-rating calculation
> all work. **There is no submission endpoint** — no code path creates a `Review`.

## Rules

1. **One review per booking.** `Review.bookingId` is unique — a review must be earned by an
   actual appointment.
2. **The window closes after 7 days.** `expiresAt` is documented as 7 days after the appointment.
3. **Ratings are 1–5** integers.
4. **Only first names are displayed.** `customerName` is stored for display as first name only.
5. **Businesses may respond once** — `response` + `respondedAt`.
6. **`internalAdmin` can hide a review** — `isHidden: true` excludes it everywhere public.
7. **Unregistered reviewers are supported** — `userId` is nullable.

## The model

| Field | Purpose |
|---|---|
| `bookingId` | Unique — the entitlement to review |
| `businessId` | Denormalised for indexed lookup |
| `userId` | Nullable — null for unregistered customers |
| `customerName` | Display name (first name only) |
| `rating` | 1–5 |
| `comment` | Optional free text |
| `response` / `respondedAt` | The business's reply |
| `isHidden` | Moderation flag |
| `expiresAt` | Review window close (7 days post-appointment) |

## Public display

`GET /api/v1/public/businesses/:slug` returns:

- The **10 most recent** non-hidden reviews (id, name, rating, comment, response, date)
- `averageRating` — computed over **all** non-hidden reviews, rounded to one decimal
- `reviewCount` — total non-hidden

```ts
const avgRating = allReviews.length > 0
  ? allReviews.reduce((sum, r) => sum + r.rating, 0) / allReviews.length
  : null;
// → Math.round(avgRating * 10) / 10
```

Note the two queries: the profile `include` fetches the latest 10 for display, then a separate
`findMany` pulls every rating for the average. Both filter `isHidden: false`.

`averageRating` is `null` — not `0` — when there are no reviews, so the UI can distinguish
"unrated" from "rated badly".

## Code map

| Concern | Location |
|---|---|
| Model | `packages/db/prisma/schema.prisma` → `Review` |
| Public read + average | `apps/api/src/routes/public.routes.ts` → `GET /businesses/:slug` |

## Gaps

This domain is the least complete in the system. Missing entirely:

- **Submission endpoint** — nothing creates a `Review`.
- **`expiresAt` enforcement** — the field is required by the schema but no code sets or checks it.
- **Business response endpoint** — `response`/`respondedAt` are readable, not writable.
- **Moderation endpoint** — `isHidden` has no admin toggle.
- **Invitation flow** — no post-appointment SMS or email asking for a review.
- **`BookingStatus.completed`** is never set by any code path, so there is no signal that an
  appointment happened and a review is now due.

### If building this out

The natural design, consistent with the rest of Calendra:

1. A job (or the reminder worker) marks past confirmed bookings as `completed`.
2. That transition sends a review invitation SMS containing the `bookingToken`.
3. `POST /public/reviews/:bookingToken` accepts the rating — the token is the credential, exactly
   as it is for self-cancellation. → [[Public-Booking-Flow]]
4. `expiresAt` is set to appointment + 7 days at booking time and checked on submission.
5. `PATCH /client/reviews/:id` for the business response; `PATCH /internal/reviews/:id` for
   moderation.

## Related

[[Public-Booking-Flow]] · [[Notifications]] · [[Multi-Tenancy]]
