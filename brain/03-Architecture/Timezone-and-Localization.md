---
title: Timezone and Localization
type: architecture
status: active
created: 2026-07-27
updated: 2026-10-26
tags: [utils, web, config, api]
source:
  - packages/utils/src/datetime.ts
  - apps/api/src/routes/internal.routes.ts
  - packages/config/src/sms.ts
  - apps/web/src/contexts/LanguageContext.tsx
related:
  - "[[Availability-Engine]]"
  - "[[Analytics]]"
  - "[[Notifications]]"
---

# Timezone and Localization

> Calendra runs in one timezone (`Europe/Skopje`) and three languages (mk, en, sq).
> Getting the timezone wrong shifts appointments by an hour twice a year — this is the note to
> read before touching any date code.

## The storage rule

| Kind of value | Stored as | Example |
|---|---|---|
| **Times of day** (business hours, breaks, staff overrides) | `String` `"HH:MM"` in **MK local wall-clock** | `"09:00"` |
| **Timestamps** (booking start/end, createdAt) | `DateTime` in **UTC** | `2026-07-27T07:00:00Z` |
| **Dates** (closures) | `@db.Date` | `2026-07-27` |

The split is deliberate. A salon opens at 09:00 local **all year** — that fact must not drift
when DST changes. Storing hours as UTC would make them wrong for half the year.

The consequence: **times of day must be converted per-date**, because the offset depends on
whether that date falls in CET (UTC+1) or CEST (UTC+2).

## The conversion helpers

`packages/utils/src/datetime.ts`:

| Function | Purpose |
|---|---|
| `getMKOffsetMinutes(dateStr)` | Offset in minutes for a given date — 60 winter, 120 summer |
| `mkLocalTimeToUtc(localTime, dateStr)` | `"09:00"` + date → `"08:00"` or `"07:00"` UTC |
| `mkLocalToUtc(dateStr, timeStr)` | Date + time → a UTC `Date` |
| `formatMKDateISO(date)` | UTC `Date` → MK-local `"YYYY-MM-DD"` |
| `formatMKTimeHHMM(date)` | UTC `Date` → MK-local `"HH:MM"` |
| `formatMKDate` / `formatMKTime` / `formatMKDateTime` | Display strings (`mk-MK` locale) |
| `startOfDayMK(date)` | MK midnight as a UTC `Date` |
| `addMinutes`, `addHours`, `hoursBetween` | Plain arithmetic |

### The DST-safe probe

```ts
export function getMKOffsetMinutes(dateStr: string): number {
  const probe = new Date(`${dateStr}T12:00:00Z`);   // noon UTC
  ...
}
```

**Noon is chosen on purpose.** DST transitions happen at 02:00–03:00 local. Probing at midnight
could land on either side of the jump; noon never can.

### String-in, string-out

`mkLocalTimeToUtc` takes and returns `"HH:MM"` strings rather than `Date` objects, because
[[Availability-Engine]] compares times as strings internally. Keeping it a pure string transform
avoids dragging `Date` objects through the slot pipeline.

It wraps with `((x % 1440) + 1440) % 1440` so a conversion crossing midnight in either direction
stays valid.

## Where it matters

### Availability
Business hours, breaks, and staff overrides are all converted to UTC for the date being queried
before slot maths runs. → [[Availability-Engine]]

### Analytics bucketing
Revenue is grouped by **MK calendar date**, not UTC:

```ts
const mkFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Skopje", ... });
```

`en-CA` because it formats as `YYYY-MM-DD`, making month/year extraction a substring. A booking
at 23:30 UTC on 14 July belongs to **15 July** in Skopje winter — UTC bucketing would misattribute
every evening appointment. → [[Analytics]]

### Manual booking and rescheduling
Staff enter local date and time; `mkLocalToUtc()` converts before storage. Both reschedule
endpoints go through it — the client one always did, the internal one since 2026-10-26
(→ [[2026-10-26-internal-reschedule-timezone]]). The internal appointments page builds its
optimistic row with the same helper, so what the admin sees after saving is the instant that
was stored rather than one read from the browser's own timezone.
→ [[Manual-Booking-and-Rescheduling]]

### SMS
Dates are formatted for display with `Intl.DateTimeFormat("mk-MK", { timeZone: "Europe/Skopje" })`.

## Languages

Three supported locales: **mk** (Macedonian, primary), **en** (English), **sq** (Albanian).

`SupportedLocale = "mk" | "en" | "sq"` in `@bookit/types`.

### Frontend
`apps/web/src/contexts/LanguageContext.tsx` provides the active language and translation
lookups: one flat `Record<string, string>` per language, roughly a thousand keys each. The choice
is stored in `localStorage` under `calendra_language`.

**One exception.** The words *inside* the homepage's illustrative mock-ups — the sample salon, its
staff and clients, the overnight activity feed — live in
`apps/web/src/components/home/home-copy.ts`, typed and keyed by language. They are arrays and
tuples, which a flat string map cannot hold, and they are set dressing rather than interface
copy. Real page copy still belongs in `LanguageContext`.

### SMS
`packages/config/src/sms.ts` holds all eight templates in all three languages
(`BOOKING_RESCHEDULED` joined them 2026-10-26 → [[2026-10-26-reschedule-sms]]).
`sendSms()` defaults to **mk**.

> ⚠️ No caller passes a locale, so **every SMS goes out in Macedonian** regardless of the
> language the customer browsed in — the en and sq columns are written, typechecked and tested,
> and unreachable in production. → [[Notifications]], [[Backlog]] IMP-07

### In-app notifications
SYSTEM notifications store `messageKey` + `messageParams` instead of rendered text, so the UI
translates at display time. Changing language retranslates history. Admin-typed messages have no
key and render verbatim. → [[Notifications]]

## Rules for new date code

1. **Never construct a `Date` from a local string without conversion.**
   `new Date("2026-07-27T09:00")` is server-local, not MK-local, and so is
   `new Date(y, mo - 1, d, h, min)`. The second form is the one that slips through review,
   because it looks like arithmetic rather than parsing — it is how the internal reschedule
   was wrong for months. → [[2026-10-26-internal-reschedule-timezone]]
2. **Never assume a fixed offset.** Always go through `getMKOffsetMinutes()`.
3. **Bucket by MK date, not UTC date**, for anything users see as "today".
4. **Store times of day as local strings**; store instants as UTC.
5. **Use `en-CA`** when you need a sortable `YYYY-MM-DD` from `Intl`.

## Edge cases

- **The transition hour.** On the spring-forward date, 02:00–03:00 local does not exist. A
  business open 00:00–06:00 would generate slots in a nonexistent hour. No business has such
  hours today.
- ~~**Server timezone leakage.**~~ **Fixed 2026-10-20 — and this note was wrong about it.**
  See the correction below.
- ~~**Availability day window** uses a UTC day.~~ **Fixed 2026-10-20** with `mkDayRangeUtc()`.
  The same change found that the query tested *containment* (`endTime <= dayEnd`), so a booking
  running past local midnight was invisible to the engine and its slots looked free. It is
  overlap-based now. → [[Availability-Engine]]
- ~~**The internal reschedule read the admin's date and time in the server's zone.**~~
  **Fixed 2026-10-26.** `PATCH /internal/appointments/:id` built the new start with
  `new Date(y, mo - 1, d, h, min)`, so on the UTC containers production runs a 14:30 Skopje
  appointment was stored as 14:30Z — one hour late in winter, two in summer. On a developer
  machine the error is the host's whole offset: nine hours on `America/Los_Angeles`, measured
  by reverting the fix under the new test. → [[2026-10-26-internal-reschedule-timezone]]

### Correction: `mkLocalToUtc` was returning wrong answers, not just a host-dependent intermediate

> This note previously said the correction "makes the result right, but the intermediate depends
> on the host's timezone". **The result was wrong**, by the host's own UTC offset. The old code
> built `new Date(\`${dateStr}T${timeStr}:00\`)` — a zoneless ISO string, which Node parses in the
> *host's* local time — and the correction it then applied only cancelled out when the host was
> already UTC.
>
> Measured on an `America/Los_Angeles` machine, 2026-10-20:
>
> ```
> mkLocalToUtc("2026-05-19", "00:00")
>   returned  2026-05-19T05:00:00.000Z
>   correct   2026-05-18T22:00:00.000Z     ← seven hours out
> ```
>
> It stayed hidden because production containers run UTC and `packages/utils/vitest.config.ts`
> pins `TZ: "UTC"`. `apps/api` does **not** pin it (→ [[Backlog]] FIX-23, *the vitest-config one* —
> that id names two items, → DISC-19), which is how a new
> absolute-instant assertion finally caught it.

**How it works now.** The wall clock is interpreted as if it were UTC, then Skopje's offset *at
that instant* is subtracted — read through `formatToParts` on an explicit instant and zone, so
the host timezone is never consulted. This is the same technique `getMKOffsetMinutes()` already
used, which is why that function (and `mkLocalTimeToUtc()`, built on it) were never affected.

It takes **two passes**: the offset needed is the one in force at the answer, and the answer is
not known yet. A single pass gets both DST transition days wrong — midnight on 2026-03-29 is
still UTC+1 although noon that day is UTC+2. The second pass re-reads the offset at the
candidate instant.

Verified by running the whole `@bookit/utils` suite under UTC, America/Los_Angeles, Asia/Tokyo,
Europe/Skopje and Pacific/Kiritimati — identical in all five.
→ [[2026-10-20-availability-window-and-timezone]]

## Related

[[Availability-Engine]] · [[Analytics]] · [[Notifications]] · [[Manual-Booking-and-Rescheduling]]
