---
title: The self-cancel endpoint gets a rate limiter
type: change
status: active
created: 2026-11-28
updated: 2026-11-28
change_type: security
scope: api
commit: cfea8a8
tags: [security, rate-limiting, booking, public-api]
source:
  - apps/api/src/middleware/rate-limit.middleware.ts
  - apps/api/src/middleware/rate-limit.middleware.test.ts
  - apps/api/src/routes/public.routes.ts
related:
  - "[[Security-Controls]]"
  - "[[Public-Booking-Flow]]"
  - "[[2026-11-28-notification-log-stops-storing-message-content]]"
  - "[[Backlog]]"
---

# The self-cancel endpoint gets a rate limiter

**IMP-40.** Commit `cfea8a8` on `dev`.

## What changed

`DELETE /api/v1/public/bookings/:token` now carries `cancelBookingLimiter` — **20 requests per 15
minutes per IP**. It was the only state-changing public route with no limiter at all:

| Route | Limiter |
|---|---|
| `POST /otp/send` | `otpSendLimiter` |
| `POST /otp/verify` | `otpVerifyLimiter` |
| `POST /bookings` | `bookingLimiter` |
| `POST /bookings/deposit` | `bookingLimiter` |
| `DELETE /bookings/:token` | **none** → now `cancelBookingLimiter` |

## Why — and what this is *not*

**It does not close a brute-force hole, and the note says so deliberately.** `Booking.bookingToken`
is `crypto.randomBytes(6)` — 48 bits. Exhausting that space at 1,000 req/s takes **~8,900 years**,
and landing on *any one* of ~10,000 live tokens still averages **~325 days** of sustained flooding.
Writing this up as "an unexpiring credential with no rate limit" would have been true and
misleading, and a reader who checked the arithmetic would then have discounted the rest of the
section. The entropy is ample.

Two things the gap did leave:

1. **Unbounded attempts against a token obtained some other way.** The token travels by SMS, and
   until [[2026-11-28-notification-log-stops-storing-message-content]] it also sat in
   `notification_logs.payload` in clear — so "obtained elsewhere" was not hypothetical. Guessing
   was never the risk; replaying was.
2. **A cheap denial-of-service surface, which is the stronger reason.** Every request is an indexed
   lookup against a **scale-to-zero** database. An unthrottled endpoint is therefore a free way to
   hold the compute awake — and that is exactly the mechanism that exhausted Neon's per-project
   allowance and took production offline from 2026-11-17 (IMP-37). The same outage shape, reached
   by a different path, which is what makes this worth more than tidiness.

## The numbers, and one deliberate choice

**20 per 15 minutes per IP** — twice `resetPasswordLimiter`'s allowance, because a cancel link is
sent to *every* customer rather than requested by one, and mobile-carrier NAT in North Macedonia
puts many customers behind a single address.

**Successes are counted, not just failures.** `express-rate-limit` offers
`skipSuccessfulRequests`, which would have been kinder to a shared NAT — a customer clicking their
own link would never consume quota. It was rejected: successful requests are database lookups too,
so exempting them would exempt precisely the traffic that reason 2 above is about. The choice is
pinned by a test so it does not get "optimised" later without the argument being revisited.

**[[Backlog]] IMP-01 still applies.** This counter is in-process and per-instance, like every
limiter beside it. A second API instance halves its effectiveness. Nothing here escapes that.

## Tests

Six new; `@bookit/api` 631 → **637**, 4/4 turbo tasks, 1,333 across the monorepo, no new type
errors (17 before, 17 after). They run against a real HTTP server with faked `X-Forwarded-For`,
matching the existing harness, and they pin:

- the 20-request allowance and the 429 / `RATE_LIMITED` shape on the 21st;
- per-IP isolation;
- **that failures count** — an enumeration sweep produces 400s, and if those were free the limiter
  would throttle nothing that matters;
- **that successes count** — the deliberate choice above;
- **that the bucket is namespaced** (`cancel-booking:` vs `booking:`), so a customer who has just
  booked is not refused a cancel, and vice versa.

## Found on the way

`RATE_LIMIT_BOOKING_CREATE = { max: 10, windowMinutes: 60 }` in `packages/config/src/booking.ts`
is **imported by nothing**. `bookingLimiter` hardcodes the same numbers in
`rate-limit.middleware.ts`, so the constant is a dead duplicate that happens to agree today and
would not be noticed if it stopped agreeing. Recorded here rather than as a backlog row — it is one
dead constant, and the backlog is long enough that a row for it would be noise. Worth deleting, or
wiring up, next time that file is open.

## Related

[[Security-Controls]] · [[Public-Booking-Flow]] ·
[[2026-11-28-notification-log-stops-storing-message-content]] · [[Changelog-Index]] · [[Backlog]]
