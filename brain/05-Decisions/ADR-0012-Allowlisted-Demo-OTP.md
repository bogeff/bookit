---
title: ADR-0012 — A demo OTP bypass is bounded by an allowlist, not by the environment
type: decision
status: active
decision_status: accepted
decided_on: 2026-12-01
created: 2026-12-01
updated: 2026-12-01
tags: [adr, otp, security, booking, demo]
source:
  - apps/api/src/services/otp.service.ts
  - apps/api/src/services/otp.service.test.ts
related:
  - "[[OTP-Verification]]"
  - "[[Public-Booking-Flow]]"
  - "[[Security-Controls]]"
  - "[[Environment-Variables]]"
  - "[[ADR-0010-Single-Production-Environment]]"
  - "[[Backlog]]"
---

# ADR-0012 — A demo OTP bypass is bounded by an allowlist, not by the environment

## Status

✅ Accepted — 2026-12-01

## Context

Calendra needs to demonstrate the public booking flow, and it cannot. No deployed environment has
an SMS provider (**IMP-32**), so the code a customer waits for is never sent — the transport's
unconfigured branch `console.warn`s and returns *normally*, so the API even reports it as sent.

The existing escape hatch does not help. `OTP_DEV_BYPASS=true` makes the API accept `000000` for
**any** phone, and **FIX-01** deliberately barred it from production after the earlier guard —
`NODE_ENV !== "production"` on its own — turned every environment that was not *explicitly*
production into an open door. That guard is correct and was not up for renegotiation.

So the question was never "how do we re-open the bypass for a demo". It was **what kind of bypass
is defensible on a public deployment at all.**

## Decision

A **second, separate** mechanism: a fixed code that verifies only the phone numbers on an explicit
allowlist.

- Two variables, **both** required: `DEMO_OTP_CODE` and `DEMO_OTP_PHONES`.
- Neither has a default. Missing, malformed or empty means **off** — never permissive.
- The code must be exactly `OTP_CODE_LENGTH` digits. A typo switches the feature off rather than
  matching loosely.
- Allowlist entries are normalised with `normalizePhone()` and checked with `isValidMKPhone()`, so
  `070111222` and `+389 70 111 222` are one entry and a malformed entry is dropped with a warning.
- It is **not** gated on `NODE_ENV`. Production may switch it on.
- The API warns at boot while it is on, carrying the **count** of allowlisted numbers and never
  the numbers themselves — this project keeps phone numbers out of log storage (**FIX-27**,
  **FIX-37**).

`OTP_DEV_BYPASS` is untouched: still any-phone, still barred from production.

## Why the allowlist, and not the environment

**The control is *who*, not *where*.** A bypass keyed on the environment asks "is this deployment
safe?" — a question about configuration that no process can answer about itself. Assuming it could
is precisely what FIX-01 found to be false. A bypass keyed on an allowlist asks "is this *this*
number?", which the process can answer exactly.

The consequence is the whole argument: **knowing the demo code buys an attacker nothing.** They
cannot verify a number the operator did not list, so no real customer's phone can be claimed with
it. The code's secrecy is therefore not load-bearing — it is six digits, and six digits is not a
secret. The allowlist is the secret-free control that replaces it.

It also makes the blast radius inspectable: it is the contents of one environment variable, and it
is finite.

## Rejected alternatives

**Hardcode a fixed code in the source** — the original request. It re-opens FIX-01 without even
its environment gate, and `123456` is the first code anyone tries: whoever found the site could
verify any number and book as any customer. It also lands permanently in git history and in the
deployed bundle, where "turn it off" means another release.

**Relax `OTP_DEV_BYPASS` so production may use it** — one variable, no new concepts, and it hands
straight back the any-phone hole FIX-01 closed.

**Demo on a non-production environment** — genuinely the safest option, and still the better one
whenever it exists. [[ADR-0010-Single-Production-Environment]] left Calendra with a single tier, so
there is nowhere to point a demo that is not production. This returns with **FEAT-33**.

**An admin-issued, per-number, short-lived demo token** — stronger, and the right shape if demos
become routine. Rejected as disproportionate today: it needs an endpoint, a role check, a UI and a
storage model to replace two environment variables.

## Consequences

- Production can be configured to accept a known code for a known, finite set of numbers. That is
  a deliberate and recorded weakening of the OTP trust boundary **for those numbers and nothing
  else**.
- **Somebody has to remember to unset it.** The boot warning is the only reminder, and a warning
  in a log nobody reads is a weak control. This is the thinnest part of the decision.
- Two bypasses now live in `verifyOtp` and must not be allowed to merge into one. The suite pins
  them apart: configuring the demo does **not** re-enable `000000` in production.
- The allowlist is MK-only, because `isValidMKPhone()` is. A demo for a non-MK number needs this
  revisited — consistent with the rest of the platform, which is MK-only by design.

## Revisit when

- There is a second environment again (**FEAT-33**) — demo there and delete this.
- An SMS provider is configured (**IMP-32**) — real codes arrive and the need mostly goes.
- Demos become routine rather than occasional — build the admin-issued token instead.
