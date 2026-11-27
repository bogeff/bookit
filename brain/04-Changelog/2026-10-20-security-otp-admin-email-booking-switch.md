---
title: Opt-in OTP bypass, no personal admin fallback, enforce the booking switch
type: change
status: active
created: 2026-10-20
updated: 2026-10-20
change_type: security
scope: api
commit: 31b178f
tags: [security, otp, email, booking, multi-tenancy]
source:
  - apps/api/src/services/otp.service.ts
  - apps/api/src/services/email.service.ts
  - apps/api/src/lib/booking-validation.ts
  - apps/api/src/routes/public.routes.ts
related:
  - "[[OTP-Verification]]"
  - "[[Public-Booking-Flow]]"
  - "[[Security-Controls]]"
  - "[[Environment-Variables]]"
---

# Opt-in OTP bypass, no personal admin fallback, enforce the booking switch

**Type:** security · **Scope:** api · **Commit:** `31b178f` · **Date:** 2026-10-20

Closes **FIX-01**, **FIX-02**, **DISC-11**.

## What changed

**FIX-01 — the dev OTP bypass is now opt-in.** It was `NODE_ENV !== "production"`.
It is now `OTP_DEV_BYPASS === "true" && NODE_ENV !== "production"`, and the API warns
at boot when it is on.

**FIX-02 — `ADMIN_EMAIL` has no fallback.** It defaulted to a hardcoded personal
address. It is now `""`, and `sendAdminRegistrationAlert()` skips the send with a
warning naming the business that went unannounced.

**DISC-11 — `isOnlineBookingEnabled` actually gates booking.** `checkBookable()` in
`apps/api/src/lib/booking-validation.ts` answers approval and the business's own
switch together. Availability, the OTP booking path and the deposit path all use it
and return **403 `ONLINE_BOOKING_DISABLED`**.

## Why

### FIX-01 — "not production" was never the right test

The old guard assumed the only non-production environment is a laptop. It is not.
The dev API is internet-facing (see **FIX-19**), and anything whose `NODE_ENV` was
never explicitly set to `production` — a staging container, a preview, a
misconfigured deploy — accepted the literal code `000000` for **any phone number,
from anyone**. That is the entire OTP trust boundary, open by default on every
environment that was not deliberately production.

Inverting the default is the fix: an environment now has to *ask* for the bypass.
The `NODE_ENV` check is kept as a second guard, so even an environment that asks for
it cannot have it in production.

### FIX-02 — a default recipient is worse than no recipient

With a fallback, a missing `ADMIN_EMAIL` looked exactly like a working
configuration: alerts sent, nobody noticed, and they arrived in one person's inbox
instead of a role account. Failing loudly and visibly in the logs is the behaviour
that actually gets fixed.

### DISC-11 — two different questions were being answered by one check

`status === "approved"` is *Calendra's* decision that this business may trade.
`isOnlineBookingEnabled` is the *business's own* decision about whether it currently
wants online reservations. The endpoints only ever checked the first, so the switch
merely hid the business from the homepage listing — anyone holding a direct link
could still book it.

**403, not 404, and a distinct code.** The business exists and is refusing; saying
"not found" would be a lie the UI cannot act on. But an *unapproved* business still
reports `NOT_FOUND` whichever way its switch is set — otherwise the switch becomes a
probe for businesses that are not public yet.

## Files touched

- `apps/api/src/services/otp.service.ts` — the opt-in guard plus a boot warning
- `apps/api/src/services/email.service.ts` — no fallback; skip-with-warning
- `apps/api/src/lib/booking-validation.ts` — `checkBookable()`, `BookabilityFailure`
- `apps/api/src/routes/public.routes.ts` — `respondUnbookable()` + the three guard sites
- `apps/web/.../book/[businessSlug]/BookingPageContent.tsx` + `page.tsx` — show the
  "online booking is off" state instead of letting the customer reach a 403
- `apps/web/src/contexts/LanguageContext.tsx` — two keys × mk/en/sq
- `.env.example` — documents `ADMIN_EMAIL`, `OTP_DEV_BYPASS` and the SMTP block

## Impact

**Breaking for local development.** `000000` stops working until `OTP_DEV_BYPASS=true`
is set. It has been added to the local `apps/api/.env` (untracked). **Any deployed
environment that was relying on it will stop accepting it — which is the point.**

**Operators must set `ADMIN_EMAIL`** or registration alerts stop arriving. The log
line names each business that went unannounced, so nothing is lost silently.

**Businesses with online booking switched off** are now genuinely unbookable. If any
business had the switch off while still expecting direct-link bookings, those stop.

## Docs updated

- [[OTP-Verification]] — the bypass section, and `## Gaps`
- [[Public-Booking-Flow]] — the new 403 and where it is raised
- [[Security-Controls]] — both hardening items
- [[Environment-Variables]] — `OTP_DEV_BYPASS`, `ADMIN_EMAIL`, `WEB_BASE_URL`
- [[Backlog]] — FIX-01, FIX-02, DISC-11 struck

## Verification

- 5 new OTP tests pinning the matrix: opted-in non-production accepts; unset
  non-production rejects; `NODE_ENV` entirely unset rejects; production with
  `OTP_DEV_BYPASS=true` still rejects; only the literal `000000` is accepted.
- 1 new email test: nothing is sent and a warning is logged when `ADMIN_EMAIL` is unset.
- 7 new `checkBookable` tests including the "prefer NOT_FOUND over
  ONLINE_BOOKING_DISABLED for an unapproved business" case.
- Full `pnpm turbo run test` green.

## Related

[[OTP-Verification]] · [[Security-Controls]] · [[Public-Booking-Flow]] · [[Changelog-Index]]
