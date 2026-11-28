---
title: notification_logs stops storing message content
type: change
status: active
created: 2026-11-28
updated: 2026-11-28
change_type: security
scope: api
commit: 97d53b3
tags: [security, otp, notifications, credentials, gdpr]
source:
  - apps/api/src/services/notification.service.ts
  - apps/api/src/services/notification.service.test.ts
  - packages/db/prisma/schema.prisma
  - packages/db/prisma/migrations/20261128000000_notification_log_payload_nullable/migration.sql
related:
  - "[[Notifications]]"
  - "[[OTP-Verification]]"
  - "[[Security-Controls]]"
  - "[[ADR-0011-Erasure-Is-Anonymisation-In-Place]]"
  - "[[Backlog]]"
---

# `notification_logs` stops storing message content

**FIX-37**, and it closes IMP-35's neighbour in spirit: a table that quietly held credentials.
Commit `97d53b3` on `dev`.

## What changed

`sendSms()` wrote a row for every send attempt holding `payload: { message, vars }` — the fully
rendered message body *and* the structured variables that produced it. It no longer writes that
column at all. `payload` becomes nullable
(`20261128000000_notification_log_payload_nullable`), and the row now carries only `channel`,
`recipient`, `template`, `status`, `error` and `sentAt`.

## Why

**The table was a plaintext credential store.** Three templates carried a live secret into it:

| Template | The credential | How it got there |
|---|---|---|
| `OTP_VERIFY` | the OTP | `vars.code`, and inside the rendered body |
| `BOOKING_CONFIRMED` | `bookingToken` | the template ends `Код: {{bookingToken}}` |
| `BOOKING_REMINDER` | `bookingToken` | inside `{{cancelUrl}}` — `` `${webBaseUrl()}/cancel/${token}` `` |

The OTP case is the sharpest, because the codebase already knew the code was a secret:
`otp.service.ts:31` bcrypt-hashes it into `OtpCode.codeHash`, and `:39` then handed the
**plaintext** to `sendSms`, which persisted it. The same credential, hashed in one table and in
clear in another, eight lines apart.

`bookingToken` is `@unique` on `Booking` and is the customer's self-cancel credential, valid until
the appointment. And `NotificationLog` is `@@index([recipient])`, so **both were queryable by
phone number**. OTP is the authentication mechanism for the whole public booking flow, which makes
this booking takeover rather than an information leak.

**It was not latent.** The log is written on *every attempt*, and an unconfigured transport returns
without throwing (FIX-27) — so `status` records `"sent"` and the row is written regardless. Every
OTP ever requested in production has been writing its plaintext code here for as long as the
booking flow has been live, independent of IMP-32.

**And nothing ever read it.** The only reference to the model anywhere in the repository is this
one `create`. No endpoint, no report, no admin view, and nothing reads `.payload`. A delivery audit
needs to answer *did we try, to whom, with which template, did it work* — and the five remaining
columns do that. The message still reaches the transport; only the persisting stopped.

## Risk

Low. The column is **made nullable rather than dropped**, deliberately: dropping it would have
purged the existing credentials as a side effect of a schema change, and this way the purge stays a
decision and the migration stays reversible. Nothing reads the column, so nullable-and-unwritten
breaks no caller.

The migration is **written and not applied** — no database is reachable until Neon's allowance
resets on 2026-12-01. It applies itself at container boot on the next release (`Dockerfile:23`,
per DISC-25), so it needs no manual step, only watching.

`@@index([recipient])` is left in place. It has no query behind it and is pure cost, but removing
it is tidying rather than security, and `recipient` is PII whose treatment belongs to
[[ADR-0011-Erasure-Is-Anonymisation-In-Place]]'s personal-data registry.

## What is still open

**The purge.** Stopping the write does nothing about rows already there, and that half needs a
reachable database. It must be scoped by `template` across **all three** keys above — a purge
limited to `OTP_VERIFY` and `BOOKING_CONFIRMED` would leave the cancel token sitting in every
reminder row, which is the mistake this note exists partly to prevent. FIX-37 stays `open` for it.

## Tests

Six new, in a dedicated describe block; `@bookit/api` 625 → **631**, 4/4 turbo tasks, 1,327 across
the monorepo. No new type errors (17 before, 17 after, none in the touched files).

They assert against the **whole serialised `create` argument** rather than against the absence of a
`payload` key, so they fail if a credential is reintroduced through any field under any name — one
per credential, including the token-inside-a-URL case. One test pins that the rendered body still
reaches the transport, because a fix that broke delivery would have passed every other assertion
in the block.

## Found on the way

Two stale cells in [[Data-Model]]'s notifications table, corrected in the same commit under R7
since the table was already being edited:

- `NotificationPreference` was described as **unused by any send path**. It is not: `skipReason()`
  in `reminder.service.ts` reads `reminderSms` and skips an opted-out customer. The other five
  flags are still unread.
- `ReminderQueue` was described as having **no worker**. `drainReminderQueue()` has existed since
  the reminder worker shipped on 2026-10-20.

## Related

[[Notifications]] · [[OTP-Verification]] · [[Security-Controls]] · [[Data-Model]] ·
[[ADR-0011-Erasure-Is-Anonymisation-In-Place]] · [[Changelog-Index]] · [[Backlog]]
