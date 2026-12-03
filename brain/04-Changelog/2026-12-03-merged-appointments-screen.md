---
title: One appointments screen, with an error state that tells the truth
type: change
status: active
created: 2026-12-03
updated: 2026-12-03
change_type: feature
scope: web
commit: "—"
tags: [web, design, night-shift, client-portal, appointments, accessibility]
source:
  - apps/web/src/app/(client)/client/business/appointments/page.tsx
  - apps/web/src/app/(client)/client/business/bookings/page.tsx
  - apps/web/src/lib/appointments.ts
related:
  - "[[Design-Handoff-Admin-Surfaces]]"
  - "[[Manual-Booking-and-Rescheduling]]"
  - "[[Backlog]]"
---

# One appointments screen, with an error state that tells the truth

**Type:** feature · **Scope:** web · **Commit:** `—` · **Date:** 2026-12-03

## What changed

`business/appointments` is now the single appointments list the designs draw, and
`business/bookings` is a redirect to it. **DISC-30 / F-3 closed.**

The surviving screen carries the columns of both generations: time and date, client, service,
staff, **price**, **deposit** and the **full status vocabulary** from `bookings`, plus the booking
code. The only column not carried across is **For payment**, which the design drops because it is
price minus deposit and both are on the row.

| | Was | Now |
|---|---|---|
| Table | Two hand-rolled tables | One `DataTable` |
| Status | Two vocabularies | One `StatusPill`, five tones |
| Failed load | A toast, then an empty list | `ErrorState` with a retry |
| Editing | Inline row editor **and** a modal | The modal, from a row menu |
| Cancelling | One row at a time | One row, or a selection |
| Filters | Code search, past toggle | Plus staff and status |

## The error state is the point

The old screen caught a failed load into a transient toast and left the list empty, so an
unreachable API rendered **"No upcoming appointments"** — the exact shape of IMP-41, and the
reason a two-week database outage looked to operators like a platform with no bookings.

The load is now a retryable `loadAll()` with its own `loadError`, and the screen renders
`ErrorState` — `role="alert"`, a plain explanation, and a **Try again** that refetches. Three
tests pin it, including that the error state renders *instead of* the empty state.

## Bulk cancel, from one modal

The cancel modal was keyed on a single `cancelModalId`. It now takes `cancelTargets: string[]`, so
the row action and the bulk action are the same confirm with a different count — the design's M-21
"plus a bulk variant", without a second modal.

There is no bulk endpoint, so each cancellation is its own `PATCH`. A partial failure is reported
as one (`3/5`) rather than swallowed, and the rows that did cancel stay cancelled.

## Deliberate divergences

- **The row menu stays hidden on past and cancelled rows.** The comps draw `···` on every row, but
  that is a behaviour change rather than a restyle, and the screen has always hidden it. Kept, and
  the test that pins it kept with it.
- **The cancellation initiator survives.** The design's status column says only "Cancelled"; this
  screen distinguishes *with notification* from *without*, which is information the old screen
  showed and the operator uses. Folded into the status pill rather than dropped.

## Phone

The phone layout is a card per appointment — time, client, service, staff, status, deposit, price
— sharing one `RowMenu` with the table so both open the same dropdown. The two layouts render
inside one state guard, so loading, error and empty are written once.

## Tests

`@bookit/web` **485 → 493**. Eight new: the error state and its retry, the error-vs-empty
distinction, the `role="alert"`, bulk selection and its count, bulk cancel issuing one PATCH per
row, clearing a selection, and the status filter including the empty result it can produce.

Six existing tests moved with decisions they pin: the past filter became a **switch** rather than a
button (the design draws a toggle), and with two switches on the page each needed its own
accessible name.

## Not done here

The dashboard (CL-01) and the diary (CL-02). The screen's own modals are still the pre-redesign
markup inside a redesigned page — they move with FEAT-29, which owns the shared overlays.
