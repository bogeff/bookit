---
title: Reminder queue worker — the first reminder Calendra sends
type: change
status: active
created: 2026-10-20
updated: 2026-10-20
change_type: feature
scope: api
commit: b6444cd
tags: [notifications, reminders, sms, booking, worker]
source:
  - apps/api/src/services/reminder.service.ts
  - apps/api/src/index.ts
  - apps/web/src/app/(public)/cancel/[token]/CancelBooking.tsx
related:
  - "[[Notifications]]"
  - "[[Cancellation-and-Penalties]]"
  - "[[Public-Booking-Flow]]"
  - "[[System-Architecture]]"
---

# Reminder queue worker — the first reminder Calendra sends

**Type:** feature · **Scope:** api · **Commit:** `b6444cd` · **Date:** 2026-10-20

Closes **FEAT-02**. Closes the reminder half of **IMP-06**.

## What changed

`drainReminderQueue()` finds due `ReminderQueue` rows and sends the
`BOOKING_REMINDER` SMS. `startReminderWorker()` polls it every
`REMINDER_QUEUE_POLL_MINUTES` (5) from the API's boot, alongside
`checkOnboardingSLA()`, and `stopReminderWorker()` joins the shutdown path.

A `/cancel/[token]` page is added, because the reminder template's `{{cancelUrl}}`
had nowhere to point.

## Why

`createBooking()` has enqueued a reminder row 24h before every appointment since the
booking flow was built. `REMINDER_QUEUE_POLL_MINUTES` has been `5` the whole time.
**Nothing drained the queue** — so in the entire life of the product, no reminder has
ever been sent. The rows have simply accumulated.

### Claim before send, not send then mark

`sentAt` is written **first**, as an `updateMany` conditional on `sentAt: null`. Only
a row whose claim matched one record is then sent.

The trade-off is explicit: a crash between the claim and the send **loses** that
reminder. The alternative ordering — send, then mark — loses the mark instead and
texts the customer again on the next poll. For an SMS that costs money and reads to
the customer as a bug, dropping one is the better failure. It also makes the worker
safe to run on two instances without a shared lock.

### Why a row is claimed even when it is then skipped

A cancelled booking's reminder row would otherwise be re-read on every poll forever.
Claiming it retires it.

### The skip list, and the one that matters most

Cancelled, completed, no phone number, opted out — and **an appointment that has
already passed**. That last one is the reason this list exists at all: after any
downtime the queue holds rows whose appointment is in the past, and
*"Reminder: your appointment tomorrow at 11:00"* sent about yesterday is worse than
sending nothing.

### IMP-06, half closed

`NotificationPreference.reminderSms` existed with no send path consulting it. This is
the first reminder send path, so it consults it. A registered customer who opted out
is skipped; an unregistered customer has no row, and since the column defaults to
`true`, **absence means send**. The confirmation-SMS half of IMP-06 is still unwired,
so IMP-06 stays open with its scope narrowed.

### IMP-07 is not fixable here

The worker hardcodes `mk`, like every other caller. **Nothing in the schema records
which language a customer booked in** — there is no locale column on `Booking`,
`User` or anywhere else. IMP-07 needs that column before it can be fixed; the backlog
row has been updated to say so.

### The cancel page

The `BOOKING_REMINDER` template ends with `За откажување: {{cancelUrl}}`. There was a
`DELETE /public/bookings/:token` endpoint but **no page** — so shipping the worker
alone would have texted every customer a dead link. `/cancel/[token]` confirms, calls
the endpoint, and shows whatever penalty the API returns rather than computing one
(→ [[ADR-0003-Backend-Only-Business-Logic]]). It joins `/reset-password` in the
middleware's public paths.

## Files touched

- `apps/api/src/services/reminder.service.ts` — **new**
- `apps/api/src/index.ts` — start on boot, stop on shutdown
- `apps/web/src/app/(public)/cancel/[token]/` — **new** page
- `apps/web/src/middleware.ts` — `/cancel` is public
- `apps/web/src/contexts/LanguageContext.tsx` — 8 keys × mk/en/sq

## Impact

**Customers will start receiving reminder SMS.** This is new outbound traffic to real
phone numbers that has never flowed before.

> ⚠️ **Watch the first poll after deploy.** The queue has been filling since the
> booking flow shipped. Every row whose appointment is in the past is skipped, and
> every cancelled booking's row is skipped — which should be nearly all of the
> backlog — but the first drain will claim up to 50 rows and each subsequent poll
> another 50 until it is clear. Rows for genuinely upcoming appointments **will**
> send.

**SMS costs money.** `NotificationLog` records every attempt; check it after the
first few polls.

## Docs updated

- [[Notifications]] — the worker, the skip list, the claim ordering; `## Gaps` reduced
- [[Public-Booking-Flow]] — the self-cancel page
- [[System-Architecture]] — the second in-process timer
- [[Backlog]] — FEAT-02 struck; IMP-06 narrowed to confirmations; IMP-07 annotated

## Verification

- 24 tests: the due-row query, the batch cap, each skip reason, the preference
  matrix, the claim race (`count: 0` → no send), the mixed-batch tally, and the
  scheduler — immediate first run, interval, idempotent start, stop, and survival
  after a throwing drain.
- `/cancel/[token]` — 8 tests including the token URL-encoding and the
  API-reported penalty.
- **Checked live** against the running dev server: `/cancel/some-booking-token`
  renders the confirmation in Macedonian.
- Full `pnpm turbo run test` green — 472 API, 307 web.

## Related

[[Notifications]] · [[Cancellation-and-Penalties]] · [[Changelog-Index]] · [[Backlog]]
