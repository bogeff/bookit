---
title: Onboarding
type: domain
status: active
created: 2026-07-27
updated: 2026-10-13
tags: [onboarding, notifications, web, api]
source:
  - apps/api/src/lib/compute-onboarding.ts
  - apps/api/src/services/app-notifications.service.ts
  - apps/api/src/index.ts
  - apps/web/src/components/OnboardingDrawer.tsx
related:
  - "[[Business-Registration-Lifecycle]]"
  - "[[Notifications]]"
---

# Onboarding

> A six-step checklist a new business completes before it is genuinely operational.
> Tracked live, nudged in-app, and escalated to admins after 48 hours.

## Rules

1. **Six criteria, all required.** Onboarding is complete only when every one passes.
2. **The rule is one pure function** — `computeOnboardingCompleted()` — shared by the drawer,
   the internal business list, and the notification trigger. One definition, no drift.
3. **2FA counts once configured**, even if later disabled. The check is
   `twoFactorSecret != null`, not `twoFactorEnabled`.
4. **`onboardingCompletedAt` is owned by exactly one endpoint** —
   `POST /auth/me/onboarding-complete`. No background job may write it.
5. **Notifications are deduplicated** — at most one `ONBOARDING_COMPLETE` and one
   `ONBOARDING_SLA_BREACH` per business, ever.
6. **48-hour SLA.** Incomplete after that → internal admins are notified.

## The six criteria

`apps/api/src/lib/compute-onboarding.ts`:

| # | Criterion | Passes when |
|---|---|---|
| 1 | **2FA configured** | `user.twoFactorSecret != null` |
| 2 | **Profile complete** | logo URL set **and** name non-empty **and** description ≥ 5 chars **and** at least one of `phone` / `phone2` |
| 3 | **Staff** | ≥ 1 **active** staff member |
| 4 | **Business hours** | ≥ 1 `BusinessHours` row |
| 5 | **Services** | ≥ 1 `Service` row |
| 6 | **First booking** | ≥ 1 `Booking` ever recorded |

Criterion 6 is the interesting one: the checklist is only satisfied by *real use*, not just
configuration. A business is "onboarded" when it has actually taken a booking.

```mermaid
flowchart LR
    A[2FA configured] --> G{All six?}
    B[Profile complete] --> G
    C[Active staff ≥ 1] --> G
    D[Business hours set] --> G
    E[Services ≥ 1] --> G
    F[Bookings ≥ 1] --> G
    G -- yes --> H[Notify admins ONBOARDING_COMPLETE]
    G -- no --> I[Drawer keeps showing progress]
```

## How it works

### The completion check

`checkAndNotifyOnboardingComplete(businessId)` in
`apps/api/src/services/app-notifications.service.ts`:

1. Load the business with counts (`businessHours`, `services`, `bookings`) plus a separate count
   of **active** staff (the relation count cannot filter on `isActive`).
2. Run `computeOnboardingCompleted()`.
3. If incomplete → return.
4. If an `ONBOARDING_COMPLETE` notification already exists for this business → return.
5. Otherwise notify internal admins, linking to `/internal/registrations/{businessId}`.

**It deliberately does not touch `onboardingCompletedAt`.** A regression (fixed in commit
`f87605f`) had this background job writing the field, which permanently hid the congratulations
drawer before the owner ever saw it. The comment in the source records the reason — leave it alone.

### Trigger points

The check is fire-and-forget wherever a final step might land:

| Trigger | Location |
|---|---|
| 2FA setup verified | `auth.service.ts` → `verifyTwoFactorSetup()` |
| Public booking created | `public.routes.ts` → `POST /bookings` |
| Manual appointment created | `client.routes.ts` → `POST /appointments` |
| Service / staff / hours changed | `client.routes.ts`, various |

All are `.catch(console.error)` — the check never blocks a user action.

### The reminder

`ensureOnboardingReminder(businessId, businessName)` fires on **every `clientAdmin` login**.
Idempotent by design:

1. Owner already has `onboardingCompletedAt`? → stop.
2. An `ONBOARDING_REMINDER` already exists for this business? → stop.
3. Otherwise create one, linking to `/client/settings`.

Safe to call on every login; creates at most one notification per business.

### The SLA watcher

`checkOnboardingSLA()` — intended to run on a schedule:

- Finds businesses created > 48h ago whose owner still has `onboardingCompletedAt = null`.
- Skips any that already have an `ONBOARDING_SLA_BREACH` notification.
- Notifies internal admins **including the owner's phone number**, so someone can call them.

### The drawer

`apps/web/src/components/OnboardingDrawer.tsx` shows live progress with a confetti celebration
at 100%. On completion the client calls `POST /auth/me/onboarding-complete`, which sets the
timestamp **once** (`if (!existing.onboardingCompletedAt)`) so the drawer never returns — surviving
localStorage wipes and new devices.

## Code map

| Concern | Location |
|---|---|
| The rule | `apps/api/src/lib/compute-onboarding.ts` |
| Completion notify | `apps/api/src/services/app-notifications.service.ts` |
| Reminder | same → `ensureOnboardingReminder()` |
| SLA check | same → `checkOnboardingSLA()` |
| Timestamp endpoint | `apps/api/src/routes/auth.routes.ts` |
| Drawer UI | `apps/web/src/components/OnboardingDrawer.tsx` |
| Internal list computation | `apps/api/src/routes/internal.routes.ts` → `GET /businesses` |

## Edge cases

- **Two different completion notions.** `computeOnboardingCompleted()` (six criteria, live) vs
  `User.onboardingCompletedAt` (the owner clicked through the congrats). The SLA watcher uses the
  timestamp; the drawer and admin list use the computed rule. They can legitimately disagree —
  a business meeting all six criteria who never opened the drawer still counts as an SLA breach.
- **`twoFactorSecret` vs `twoFactorEnabled`** — starting 2FA setup writes the secret and sets
  `enabled: false`. So criterion 1 passes as soon as setup *starts*, not when it completes.
- **The SLA check is an in-process timer.** `apps/api/src/index.ts` runs `checkOnboardingSLA()`
  once at boot and then hourly with `setInterval`. It is per-instance — two API instances each
  run it — and a failed run is logged and otherwise ignored.
- **Description ≥ 5 characters** is a deliberate anti-placeholder guard against a one-word entry.

## Gaps

- The SLA check runs on an in-process `setInterval`, not a durable scheduler — it does not
  survive a restart mid-interval and runs once per API instance.
- No reminder escalation ladder — one nudge to the business, one alert to admins, then silence.

## Related

[[Business-Registration-Lifecycle]] · [[Notifications]] · [[Authentication-and-2FA]]
