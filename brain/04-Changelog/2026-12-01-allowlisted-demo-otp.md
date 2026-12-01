---
title: Allowlisted demo OTP, and the web confirm step stops hardcoding 000000
type: change
status: active
created: 2026-12-01
updated: 2026-12-01
change_type: feature
scope: api, web
commit: —
tags: [otp, security, booking, demo, web]
source:
  - apps/api/src/services/otp.service.ts
  - apps/api/src/services/otp.service.test.ts
  - apps/web/src/app/(public)/book/[businessSlug]/confirm/ConfirmBooking.tsx
  - apps/web/src/app/(public)/book/[businessSlug]/confirm/ConfirmBooking.test.tsx
  - .env.example
related:
  - "[[OTP-Verification]]"
  - "[[Public-Booking-Flow]]"
  - "[[Security-Controls]]"
  - "[[ADR-0012-Allowlisted-Demo-OTP]]"
  - "[[Environment-Variables]]"
  - "[[Backlog]]"
---

# Allowlisted demo OTP, and the web confirm step stops hardcoding `000000`

**FEAT-63** and **FIX-38**, from one question: *is the OTP code hardcoded in production?*

Not committed or deployed. Decision: [[ADR-0012-Allowlisted-Demo-OTP]].

## What the check found

No. `123456` appears nowhere outside test files, and production's guards hold — `OTP_DEV_BYPASS` is
unset in Railway production and `NODE_ENV` is set, so `000000` is rejected there exactly as FIX-01
intended.

**But the web client had a hardcoded check of its own, and nothing recorded it.**
`ConfirmBooking.tsx:184` rejected every code except `000000` *in the browser*, before the API was
called. So a real SMS code could never complete a booking. And when the server verify then failed
— as it must in production, with the bypass off — the page fell through to
`authToken = "mock-booking-token"` and posted the booking anyway.

The API refused that at `public.routes.ts:387` with `401 INVALID_TOKEN`, so it was a **dead end,
not an auth bypass**. The honest description is worse in a different way: the public booking flow
was **non-functional in production in both directions**, and no backlog row said so.

The in-code comment claimed the check was "already catalogued in the backlog as a P1 fix". It was
not. Only FIX-01 existed, which covered the *API* bypass and closed on 2026-10-20. **A comment
that asserts its own ticket is worth distrusting** — grep for the row before believing it.

## What changed

### The demo bypass (FEAT-63)

`verifyOtp()` gains a second bypass, deliberately separate from the dev one: a fixed code that
verifies **only** the phone numbers on an explicit allowlist.

| | `OTP_DEV_BYPASS` | demo OTP |
|---|---|---|
| Code | `000000`, fixed | `DEMO_OTP_CODE`, configured |
| Which phones | **any** | only those in `DEMO_OTP_PHONES` |
| In production | never (FIX-01) | **allowed** |
| Off by default | yes | yes — both variables required |

Why it is safe where the dev bypass is not: **the allowlist is the control, not the code.** Knowing
the code does not let anyone verify a number the operator did not list, so no real customer's phone
can be claimed with it. Six digits is not a secret; a finite list of numbers is a boundary. Full
reasoning and the rejected alternatives — including the hardcoded `123456` that was originally
asked for — are in [[ADR-0012-Allowlisted-Demo-OTP]].

Hardening that is easy to skip and matters:

- **Half-configured means off.** One variable without the other logs a warning and stays inert.
- **A malformed code means off, not loose.** The code must be exactly `OTP_CODE_LENGTH` digits, so
  a truncated or non-numeric value cannot widen into something permissive.
- **Entries are normalised and validated** — `normalizePhone()` then `isValidMKPhone()` — so
  `070111222` and `+389 70 111 222` are one entry, an invalid entry is dropped with a warning, and
  a trailing comma does not take the list down.
- **The boot warning counts the numbers, it does not print them.** Phone numbers do not go into log
  storage here (FIX-27, FIX-37) even when an operator typed them in a variable.

### The web confirm step (FIX-38)

The client-side check and the fallback token are both gone. The API is the only authority on
whether a code is valid; a code the page cannot get verified is a failed attempt, not a booking.

Two distinctions kept in the rewrite:

- A failed verify calls `handleOtpFailure()` with **no argument**, so the wording comes from the
  active locale rather than the API's English message. The three locales are the product.
- A **transport** failure is not a wrong code, so it sets the generic error instead — it must not
  consume one of the customer's three attempts or start the cooldown.

## Tests

17 new cases in `otp.service.test.ts`, which pin both halves of the ADR's claim: the demo code
works **in production** for a listed number, and is worthless for an unlisted one. Also that
configuring the demo does not re-enable `000000` in production — the two mechanisms must not merge.

The shared env helper was generalised: it now deletes every bypass variable a case does not name,
so no case can inherit a neighbour's configuration. Without that, "inert" cannot be proven inert.

`otp.service.ts` reaches 100% lines and branches.

**`ConfirmBooking.tsx` had no test at all** — which is part of how FIX-38 survived a redesign. It
has 7 now, and they are the ones that would have caught it: the typed code reaches the API, the
booking carries the token the API issued rather than a placeholder, a rejected code attempts no
booking, `000000` is an ordinary code with no special meaning, and a transport failure is reported
separately from a wrong code so it does not consume one of the customer's three attempts.

Mutation-checked in both directions, because a test that cannot fail is decoration: restoring the
hardcoded `000000` gate fails 4 of the 7, and restoring the `"mock-booking-token"` fallback fails
the other 3. Both halves of the old behaviour are pinned.

`@bookit/api` 637 → 654, `@bookit/web` 411 → 418; all four turbo tasks pass — `@bookit/utils` 201,
`@bookit/api` 654, `@bookit/ui` 84, `@bookit/web` 418, **1,357 total** across 63 files.

## Found on the way

**DISC-26 — production does not set the poll variables that [[CLAUDE]] and `.env.example` both say
it must.** Railway production sets neither `REMINDER_QUEUE_POLL_MINUTES` nor
`ONBOARDING_SLA_POLL_MINUTES`, so the committed defaults apply: **15** minutes and 1440. Nothing
polls today, because the deployed image predates the reminder worker — but `index.ts:95` reads the
variable at boot, so **the next production release starts a 15-minute poller** against a free-tier
Neon compute that suspends after five minutes. That is the shape that exhausted the allowance on
2026-11-17, and the replacement allowance reset **today**.

Which makes it a precondition of deploying this, not a footnote: set both to `0` in Railway before
any release. It is a configuration change, not a code change — the committed defaults are
deliberate and should not be edited to paper over an unset variable.

## Still true after this

- **No SMS provider on production** (IMP-32) — the demo bypass is a way to show the flow, not a fix
  for delivery. Real customers still cannot receive a code.
- **`OTP_DEV_BYPASS` is unchanged** — any-phone, and still barred from production.
- **Nothing is deployed.** Production continues to run `fd3e950`.
