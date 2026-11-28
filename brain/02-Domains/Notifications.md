---
title: Notifications
type: domain
status: active
created: 2026-07-27
updated: 2026-10-26
tags: [notifications, api, web, known-gap]
source:
  - apps/api/src/services/notification.service.ts
  - apps/api/src/routes/client.routes.ts
  - apps/api/src/routes/internal.routes.ts
  - apps/api/src/services/app-notifications.service.ts
  - apps/api/src/services/email.service.ts
  - packages/config/src/sms.ts
  - apps/api/src/services/reminder.service.ts
related:
  - "[[OTP-Verification]]"
  - "[[Manual-Booking-and-Rescheduling]]"
  - "[[Onboarding]]"
  - "[[Timezone-and-Localization]]"
---

# Notifications

> Three independent channels: **SMS** to customers, **email** to owners and admins,
> and an **in-app bell** for both portals.

## Rules

1. **SMS is transactional only** — OTP, confirmation, reschedule, cancellation, reminder,
   payout, ban. No marketing.
2. **Every SMS attempt is logged**, success or failure, in `NotificationLog` — but **never its
   content**. The row carries the channel, the recipient, the template *key*, the status and any
   error; the rendered body and its variables are not persisted. Until 2026-11-28 they were, as
   `payload: { message, vars }`, which made the table a plaintext store for OTP codes and booking
   cancel tokens. → **FIX-37**, [[2026-11-28-notification-log-stops-storing-message-content]]
3. **SMS never blocks a business action.** Booking confirmations are fire-and-forget; a dead
   gateway must not fail a booking. (OTP send is the deliberate exception — it is awaited.)
4. **Templates are per-locale** — mk, en, sq. Default is **mk**.
5. **In-app notifications are audience-scoped.** A client must never see an internal
   notification. → [[Multi-Tenancy]]
6. **System notifications carry an i18n key**, not just text, so the UI translates at render time.

## Channel 1 — SMS

### Transport abstraction

```mermaid
flowchart LR
    A["sendSms(to, templateKey, vars, locale)"] --> B[Look up template by locale]
    B --> C[Render {{placeholders}}]
    C --> D{SMS_PROVIDER}
    D -- twilio --> E[TwilioTransport]
    D -- custom --> F[CustomGatewayTransport]
    E --> G[Log attempt to NotificationLog]
    F --> G
```

Both transports **degrade gracefully**: if credentials are missing they log a warning and return
without throwing, so local development works with no gateway.

### Templates

`packages/config/src/sms.ts` — eight keys × three locales:

| Key | Sent when |
|---|---|
| `OTP_VERIFY` | Customer requests a verification code |
| `BOOKING_CONFIRMED` | Booking created (includes the cancel token) |
| `BOOKING_RESCHEDULED` | Either reschedule path moves the start time, with SMS requested |
| `BOOKING_CANCELLED_BY_BUSINESS` | Staff cancel with SMS requested |
| `BOOKING_CANCELLED_BY_CUSTOMER` | Customer self-cancels |
| `BOOKING_REMINDER` | 24h before, by the queue worker → *The reminder queue* below |
| `PAYOUT_CONFIRMED` | Payout marked complete |
| `CUSTOMER_BANNED` | Phone number suspended |

Rendering is a simple `{{key}}` substitution via `renderSmsTemplate()`; unknown keys are left
literal so a missing variable is visible rather than silently blank.

### The reschedule notification

Both reschedule endpoints send `BOOKING_RESCHEDULED` — `PATCH /client/appointments/:id` from its
field-update path, `PATCH /internal/appointments/:id` from its `date && time` branch.
→ [[Manual-Booking-and-Rescheduling]]

Three conditions, all required:

| Condition | Why |
|---|---|
| the **start instant** changed | not `slotChanged` — a staff reassignment or a duration tweak re-checks the slot but would read the customer their own time back |
| `sendSmsNotification: true` | the same opt-in flag the cancellation branch honours; a business that does not tick the box moves the booking in silence |
| a `customerPhone` on file | nowhere to send |

> The start-instant guard is what keeps this quiet in practice. Both edit forms resubmit the whole
> appointment on every save, date and time included, so a note correction arrives looking much
> like a move.

Fire-and-forget, per rule 3 — the write is already committed when the send runs. The date is
rendered `{ day: "numeric", month: "long" }` and the time `HH:MM`, both pinned to
`Europe/Skopje`, matching the cancellation messages the same endpoints send.
→ [[2026-10-26-reschedule-sms]]

### The reminder queue

`createBooking()` enqueues a `ReminderQueue` row 24h before `startTime` (only if that moment is
still in the future). `drainReminderQueue()` in
`apps/api/src/services/reminder.service.ts` empties it, polled every
`REMINDER_QUEUE_POLL_MINUTES` (5) from the API's boot by `startReminderWorker()`.

**Claim before send.** `sentAt` is written *first*, as an `updateMany` conditional on
`sentAt: null`; the row is only sent if that claim matched. Two API instances polling the same
queue therefore cannot both take a row, with no shared lock.

> The trade-off is deliberate: a crash between the claim and the send **loses** that reminder.
> The other ordering loses the *mark* instead and texts the customer twice on the next poll —
> which costs money and reads as a bug. Dropping one is the better failure.

A row is claimed **even when it is then skipped**, so a cancelled booking's reminder is retired
rather than re-read on every poll forever. At most 50 rows a pass, so a backlog after downtime
is worked through over several polls instead of opening hundreds of SMS requests at once.

**Who does not get a text:**

| Condition | Why |
|---|---|
| booking `cancelled` or `completed` | nothing to remind about |
| no `customerPhone` | nowhere to send |
| `startTime` already past | after downtime the queue holds stale rows — *"your appointment tomorrow"* about yesterday is worse than silence |
| registered customer with `reminderSms: false` | the opt-out. An absent preference row means **send**, since the column defaults to `true` |

The message's `{{cancelUrl}}` points at `/cancel/{bookingToken}` →
[[Public-Booking-Flow]]. Locale is hardcoded `mk` — see `## Gaps`.

→ [[2026-10-20-reminder-queue-worker]]

## Channel 2 — Email

`apps/api/src/services/email.service.ts`, via **nodemailer** over SMTP.
Skips sending with a warning when `SMTP_USER`/`SMTP_PASS` are unset.

| Function | Recipient |
|---|---|
| `sendRegistrationConfirmation()` | New business owner |
| `sendAdminRegistrationAlert()` | `ADMIN_EMAIL` |

Emails use a branded HTML layout (Calendra red `#E80819`) with a Macedonian footer.

## Channel 3 — In-app bell

The richest channel. `AdminNotification` + `NotificationRead`.

### Anatomy

| Field | Purpose |
|---|---|
| `source` | `ADMIN` (typed by a human) \| `SYSTEM` (generated) |
| `category` | `ADMIN_MESSAGE`, `REGISTRATION`, `ONBOARDING_REMINDER`, `ONBOARDING_COMPLETE`, `ONBOARDING_SLA_BREACH` |
| `message` | English fallback / admin-typed text |
| `messageKey` | i18n key for SYSTEM notifications (null for admin-typed) |
| `messageParams` | JSON interpolation params, e.g. `{ businessName }` |
| `link` | Optional deep link |
| `targetAudience` | `client` \| `internal` |
| `targetType` | `all` \| `specific` (when audience is `client`) |
| `targetBusinessId` | Set when `specific` |

Read state is a separate join table keyed `(notificationId, userId)`, so one notification can be
read independently by many users.

### Audience filtering

```mermaid
flowchart TD
    A[getBellNotifications] --> B{Internal role?}
    B -- yes --> C["targetAudience = internal"]
    B -- no --> D["targetAudience = client AND<br/>(targetType = all OR targetBusinessId = mine)"]
    C --> E[Latest 20, with read state]
    D --> E
```

> This filter is security-relevant. Commit `7999020` fixed a bug where client dashboards received
> internal notifications because the audience filter was missing.

### Helpers

| Function | Purpose |
|---|---|
| `notifyAdmins()` | SYSTEM notification to all internal users |
| `notifyBusiness()` | SYSTEM notification to one business |
| `createNotification()` | Full control (used by the admin compose UI) |
| `getBellNotifications()` | Latest 20 with read state |
| `getUnreadCount()` | Badge count |
| `markAsRead()` / `markAllAsRead()` | Upsert-based, preserves original `readAt` |

### Endpoints

Mirrored for both portals:

```
GET  /client/notifications/bell        GET  /internal/notifications/bell
POST /client/notifications/:id/read    POST /internal/notifications/:id/read
POST /client/notifications/read-all    POST /internal/notifications/read-all
                                       GET/POST/PATCH /internal/notifications
```

## Localization

SYSTEM notifications store `messageKey` + `messageParams`; the frontend resolves them through
`apps/web/src/lib/notification-i18n.ts` at render time. So changing the display language
retranslates historical notifications — no stored English leaks through.

Admin-typed messages have no key and render verbatim.

## Code map

| Concern | Location |
|---|---|
| SMS send + logging | `apps/api/src/services/notification.service.ts` |
| SMS templates | `packages/config/src/sms.ts` |
| Email | `apps/api/src/services/email.service.ts` |
| In-app system | `apps/api/src/services/app-notifications.service.ts` |
| Frontend i18n | `apps/web/src/lib/notification-i18n.ts` |
| Reminder model | `packages/db/prisma/schema.prisma` → `ReminderQueue` |
| Reminder worker | `apps/api/src/services/reminder.service.ts` |

## Edge cases

- **`NotificationPreference` is half-wired.** The reminder worker consults `reminderSms`. The
  confirmation SMS path still ignores `confirmationSms`, and nothing reads either `*Email`
  column.
- **Locale is not per-recipient.** `sendSms` defaults to `mk` and no caller passes anything else,
  so every customer gets Macedonian regardless of the language they browsed in. There is also
  nowhere to read a preference *from* — the schema has no locale column anywhere.
- **`expiresAt` is not filtered.** `AdminNotification.expiresAt` exists but bell queries filter
  only on `isActive`.
- **`markAllAsRead` fetches then inserts** — it reads the latest 20, filters unread, and
  `createMany` with `skipDuplicates`. Notifications beyond the newest 20 stay unread.

## Gaps

- **No UI sends `sendSmsNotification` on a reschedule**, so `BOOKING_RESCHEDULED` cannot be
  triggered by a human yet — every place the web app sends that flag is a cancel modal.
  → [[Backlog]] FEAT-31
- **`smsMessage` is accepted and discarded** on the client cancellation branch, so staff who type
  a custom cancellation message send nothing. → [[Backlog]] DISC-20
- **The templates disagree about date format** — `BOOKING_CONFIRMED` uses `20.07.2026`, the
  reschedule and cancellation messages `20 јули`. → [[Backlog]] IMP-34
- `NotificationPreference` is wired for **reminders only** — confirmations and both email
  columns are still ignored. → [[Backlog]] IMP-06
- No per-recipient SMS locale, and no column to read one from. → [[Backlog]] IMP-07
- Expired `AdminNotification` rows still show; `markAllAsRead` only reaches the newest 20.
  → [[Backlog]] IMP-14, IMP-15
- The reminder worker is an in-process per-instance timer, like `checkOnboardingSLA()`. Fine on
  one container; the same shape IMP-01 flags for the rate limiters. The claim-on-update keeps a
  second instance *correct*, just not coordinated.

## Related

[[OTP-Verification]] · [[Onboarding]] · [[Business-Registration-Lifecycle]] · [[Timezone-and-Localization]]
