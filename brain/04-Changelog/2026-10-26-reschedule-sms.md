---
title: Calendra tells the customer their appointment moved
type: change
status: active
created: 2026-10-26
updated: 2026-10-26
change_type: feature
scope: api
commit: ca1acee
tags: [notifications, sms, booking, rescheduling, internal-portal, client-portal]
source:
  - packages/config/src/sms.ts
  - apps/api/src/routes/client.routes.ts
  - apps/api/src/routes/internal.routes.ts
  - apps/api/src/services/notification.service.test.ts
  - apps/api/src/integration/client-appointments.integration.test.ts
  - apps/api/src/integration/internal-appointments.integration.test.ts
related:
  - "[[Notifications]]"
  - "[[Manual-Booking-and-Rescheduling]]"
  - "[[2026-10-26-internal-reschedule-timezone]]"
  - "[[Backlog]]"
---

# Calendra tells the customer their appointment moved

**Type:** feature · **Scope:** api · **Commit:** `ca1acee` · **Date:** 2026-10-26

Closes **FEAT-30**. Opens **FEAT-31**, **DISC-20**, **IMP-34**.

## What changed

There is an eighth SMS template, `BOOKING_RESCHEDULED`, in all three locales — and both reschedule
endpoints now send it:

- `PATCH /api/v1/client/appointments/:id` — the field-update path
- `PATCH /api/v1/internal/appointments/:id` — the `date && time` branch

It is sent when three things hold: the **start instant actually changed**, the caller passed
`sendSmsNotification: true`, and the booking has a phone number. Otherwise nothing is sent.

```
Вашата резервација за {{serviceName}} кај {{businessName}} е преместена
на {{date}} во {{time}}. Контактирајте не ако не ви одговара.
```

## Why

FEAT-30, opened this morning while fixing FIX-22 → [[2026-10-26-internal-reschedule-timezone]].
Both endpoints have recomputed `startTime` since they were written and neither has ever said a
word about it; each texted only on its cancellation branch, and `packages/config/src/sms.ts` had
no reschedule template to send even if they had wanted to.

A customer moved from 14:30 to 09:00 found out by turning up. The 24-hour reminder carries the
new time, which is the only reason the move was not entirely silent — and it is worth nothing for
a move made inside that window, which is exactly when a business is most likely to be shuffling
its day.

## The condition is the start instant, not `slotChanged`

The client path already had a `slotChanged` boolean, and reusing it whole would have been the
obvious move. It is deliberately **wider** than a reschedule:

```ts
const slotChanged =
  effectiveStaffId !== existing.staffId ||   // reassigned to another stylist
  timeMoved ||                               // ← the only part the customer is told
  endTime.getTime() !== existing.endTime.getTime();   // duration changed
```

A staff reassignment and a duration change both re-occupy the slot, so both must still re-run the
overlap check — but the template carries only service, date, time and business name. Sending on
either one reads the customer their own appointment time back as though it had moved. So the start
instant was named `timeMoved` and `slotChanged` now reads it, keeping one expression of the test.

The internal path has no such boolean (it has no conflict check at all — DISC-18), so it sets
`movedTo` inside its `date && time` branch, non-null only when the new instant differs from the
stored one.

**That last guard is the one that matters in practice**, and the client schedule page shows why
rather than merely suggesting it. Its duration handler PATCHes

```ts
body: JSON.stringify({ date: slot.origDate, time: slot.origTime, durationMinutes: newMin })
```

— the appointment's **current** date and time, resubmitted so the server can recompute the window
from a new length. `mkLocalToUtc()` turns that back into the instant already stored, so the guard
returns false and nothing is sent. Without it, every duration drag, and every note or
phone-number correction made through a form that resubmits the whole appointment, would text the
customer to tell them nothing had changed.

## Files touched

- `packages/config/src/sms.ts` — `BOOKING_RESCHEDULED` added to `SmsTemplateKey` and to all three
  locale blocks, placed after `BOOKING_CONFIRMED` so the booking lifecycle reads in order.
  `Templates` is a `Record<SmsTemplateKey, string>`, so a forgotten locale is a compile error,
  not a runtime one.
- `apps/api/src/routes/client.routes.ts` — `timeMoved` extracted out of `slotChanged`; the send
  block after the audit call. Reads the business name with its own
  `prisma.business.findUnique({ select: { name: true } })` rather than adding an `include` to the
  update, which would have changed the endpoint's response shape.
- `apps/api/src/routes/internal.routes.ts` — `movedTo` alongside `updateData`; the send block
  after the audit call, reusing the `business` and `serviceSnapshot` the handler already loaded.
- Tests, below.

Both sends are `void sendSms(...)` — fire-and-forget, matching rule 3 of [[Notifications]]. The
write has already been committed by the time they run, and a dead gateway must not fail an edit
that succeeded.

## Impact

**Opt-in, so nothing starts texting on its own.** The flag defaults to absent and the send is
skipped, so no existing caller changes behaviour. The two cancellation branches are untouched.

**No schema change, no migration.** Nothing new is stored; `NotificationLog` records the attempt
under the new template key like any other.

**It is not reachable from either portal yet** — see FEAT-31 below. Today this is an API
capability with no checkbox in front of it.

**The message is Macedonian regardless of locale**, like every other Calendra SMS: `sendSms()`
defaults to `mk` and no caller passes anything else, and there is nowhere to read a preference
from. The en and sq templates are written and tested but unreachable in production. That is the
existing IMP-07 gap, not something this change introduces or fixes.

## Three findings, left for later

- **FEAT-31** — **no UI sends the flag on a reschedule**, so FEAT-30's capability cannot be used
  by a human yet. All three places the web app sends `sendSmsNotification` are cancel modals
  (`client/business/appointments`, `client/schedule`, `internal/appointments`); the edit modals
  and the calendar's drag-to-move (`handleDragEnd` → `PATCH { date, time }`, which *is* a real
  reschedule) send no flag. P2 — the API half is the half that needed the domain decision, and the
  checkbox is a small change on a page the Night Shift redesign has not reached (FEAT-25/28).
- **DISC-20** — `smsMessage` is **accepted and discarded.** `client.routes.ts` validates it,
  destructures it on line 861, and never reads it; the cancellation branch sends the
  `BOOKING_CANCELLED_BY_BUSINESS` template regardless. Both cancel modals let staff type a custom
  message and send it, so a business believes it is writing to its customer and nothing arrives.
  Found while reading the branch this change sits beside.
- **IMP-34** — **the SMS templates disagree about dates.** `BOOKING_CONFIRMED` uses
  `formatMKDate()` → `20.07.2026`; the two cancellation templates and now this one use an inline
  long-month format → `20 јули`. A customer gets one style when they book and another when the
  appointment moves. This change joined the majority rather than widening the split. P3.

## Docs updated

- [[Notifications]] — the template table is now eight keys; new *Reschedule notification* section
  with the send conditions; rule 1's list of transactional kinds includes the reschedule;
  `## Gaps` records FEAT-31, DISC-20 and IMP-34; `source:` and `updated:` bumped.
  **Drive-by correction:** that same table still said `BOOKING_REMINDER` had **no worker sending
  it**, stale since [[2026-10-20-reminder-queue-worker]] and contradicted by this note's own
  *The reminder queue* section two headings below it. Fixed rather than left in a table being
  edited for other reasons (R7).
- [[Timezone-and-Localization]] — § *SMS* said "all seven templates"; now eight, and the
  Macedonian-only warning says plainly that the en and sq columns are written, tested and
  unreachable, linking IMP-07 rather than restating it.
- [[Manual-Booking-and-Rescheduling]] — new rule 4 (a moved start time texts the customer;
  rules renumbered 4–7 → 5–8); `timeMoved` explained under the `slotChanged` block.
  The "No reschedule notification exists anywhere" edge case is **gone**, replaced by what now
  happens on both paths and what still does not; `packages/config/src/sms.ts` added to `source:`.
- [[Backlog]] — FEAT-30 struck and linked; FEAT-31, DISC-20 and IMP-34 added.
- [[CLAUDE]] — new shipped bullet; known-gaps count re-counted.

No ADR. "Tell the customer when you move their appointment" is not a decision with live
alternatives; the one judgement call — start instant rather than `slotChanged` — is recorded
above and in [[Manual-Booking-and-Rescheduling]].

## Verification

- **`pnpm turbo run test` green** — 4 packages. The API suite is 26 files / **526 tests**, the web
  suite 405.
- **22 new tests**, and they were checked against a mutation in **both** directions, because a
  test asserting that no SMS was sent passes perfectly well against code that cannot send one:
  - Disabling both send blocks (`if (false && …)`) fails exactly the 4 tests that assert a send,
    and no others.
  - Dropping the `timeMoved` / `movedTo` guard so the flag alone decides fails exactly the 7
    silence tests — 5 on the client path, 2 on the internal one.
- **`apps/api/src/integration/client-appointments.integration.test.ts`** — new, 12 HTTP tests
  through `createApp()`, so auth, the client role check and `tenantGuard` all run for real. Three
  cases that send (summer, winter, service changed at the same time) and nine that must not:
  name-only, notes-and-phone, no flag, staff-only, duration-only, the same window resubmitted, no
  phone on file, a reschedule refused as `409 SLOT_CONFLICT`, and the cancellation branch still
  sending its own template.
- **`…/internal-appointments.integration.test.ts`** — extended from 8 tests to 14 with the same
  shape, rather than starting a second file for that endpoint.
- **`notification.service.test.ts`** — all three locales rendered through the real
  `renderSmsTemplate()` and asserted to contain no leftover `{{…}}`, which is how a typo'd
  variable name would show up; plus the `NotificationLog` row under the new template key. A
  missing locale is silent in production — `sendSms()` logs "Template not found", returns `false`,
  and the customer simply never hears — so the locales are asserted rather than assumed.
- **Date and time are asserted as Skopje wall clock in both DST halves** (`20 јули` / `08:00`
  from `06:00Z`, `15 јануари` / `14:30` from `13:30Z`). The formatters pin
  `timeZone: "Europe/Skopje"`, so these hold on any host — the same discipline FIX-22 needed.
- `tsc --noEmit` on `@bookit/api` adds **no** new errors; the two that remain are FIX-21's
  `customSlots: null` pair in `client.routes.ts`, untouched. `@bookit/config` typechecks clean.
- **Not exercised in a browser, and not exercisable yet:** no UI sends the flag on a reschedule
  (FEAT-31), and reaching either portal needs a database that is safe to click around in, which
  is FIX-20. No SMS was sent anywhere — there is no provider configured on either environment
  (IMP-32), and the transport no-ops with a warning when credentials are absent.

## Related

[[Notifications]] · [[Manual-Booking-and-Rescheduling]] · [[2026-10-26-internal-reschedule-timezone]] · [[Timezone-and-Localization]] · [[Backlog]]
