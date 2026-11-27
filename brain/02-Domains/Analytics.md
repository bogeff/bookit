---
title: Analytics
type: domain
status: active
created: 2026-07-27
updated: 2026-07-27
tags: [analytics, api, web]
source:
  - apps/api/src/routes/client.routes.ts
  - apps/api/src/routes/internal.routes.ts
related:
  - "[[Timezone-and-Localization]]"
  - "[[Deposits-and-Payments]]"
  - "[[Roles-and-Permissions]]"
---

# Analytics

> Revenue and booking metrics for the client dashboard and the internal operator dashboard.
> Everything buckets by **Macedonian calendar date**, not UTC.

## Rules

1. **`clientAdmin` only** for business analytics — `clientManager` has no financial access.
   → [[Roles-and-Permissions]]
2. **Bucketing uses MK local dates.** A booking at 23:30 UTC on 14 July is a **15 July** booking
   in Skopje winter time. Using UTC dates would misattribute evening appointments.
3. **Revenue comes from the snapshot**, not the live service price — historical figures stay
   stable when prices change.
4. **Cancelled bookings are excluded from revenue** but included in rate calculations.
5. **Percent change is `null`, not zero, when the previous period is zero** — avoids division by
   zero and a misleading "+100%".

## Client analytics

`GET /api/v1/client/analytics?period=month|year|all`

### The bucketing helpers

```ts
const mkFmt     = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Skopje", ... });
const mkDateOf  = (d) => mkFmt.format(d);              // "2026-07-27"
const mkMonthOf = (d) => mkDateOf(d).substring(0, 7);  // "2026-07"
const mkYearOf  = (d) => mkDateOf(d).substring(0, 4);  // "2026"
```

`en-CA` is chosen because it formats as `YYYY-MM-DD`, which makes month and year extraction a
simple substring. → [[Timezone-and-Localization]]

### Metrics

For each of **today**, **this month**, **this year**:

| Metric | Derivation |
|---|---|
| `count` | Number of non-cancelled bookings in the bucket |
| `earnings` | Σ `serviceSnapshot.price` |
| `deposits` | Σ `Payment.amount` where type `deposit` and status `completed` |
| `avgValue` | `round(earnings / count)`, `0` when count is 0 |

### Trends

Each current period is compared against its predecessor:

| Trend | Compares |
|---|---|
| `todayVsYesterday` | today's count vs yesterday's |
| `monthCountVsLast` / `monthEarningsVsLast` | this month vs last month |
| `yearCountVsLast` / `yearEarningsVsLast` | this year vs last year |

```ts
const pct = (curr, prev) => prev === 0 ? null : Math.round(((curr - prev) / prev) * 100);
```

`null` renders as "no comparison available" rather than a fabricated percentage.

### Defensive numeric handling

The handler is careful about types, because `serviceSnapshot` is JSON and `Payment.amount` is a
Prisma `Decimal`:

```ts
const n = Number(snap.price);
return Number.isFinite(n) ? n : 0;
```

and for deposits:

```ts
typeof p.amount?.toNumber === "function" ? p.amount.toNumber() : Number(p.amount)
```

This matters because `serviceSnapshot.price` is stored as a **string** on the public booking path
and as a **number** on the manual path. Without the coercion, `+` would concatenate strings and
produce nonsense revenue. → [[Manual-Booking-and-Rescheduling]]

## Internal dashboards

| Endpoint | Returns |
|---|---|
| `GET /internal/dashboard` | Platform-wide counters |
| `GET /internal/dashboard/trends` | Registration/business trend series |
| `GET /internal/dashboard/booking-trends` | Booking volume over time |
| `GET /internal/appointments` | Cross-tenant appointment list |
| `GET /internal/businesses` | Business list with computed onboarding status |

The internal business list runs `computeOnboardingCompleted()` per business, so operators see
setup progress at a glance. → [[Onboarding]]

## Code map

| Concern | Location |
|---|---|
| Client analytics | `apps/api/src/routes/client.routes.ts` → `GET /analytics` |
| Internal dashboards | `apps/api/src/routes/internal.routes.ts` |
| Client dashboard UI | `apps/web/src/app/(client)/client/dashboard/page.tsx` |
| Internal dashboard UI | `apps/web/src/app/(internal)/internal/dashboard/page.tsx` |

## Edge cases

- **The whole booking history is loaded into memory.** `GET /analytics` fetches *all* bookings
  for the business with `payment` and `staff` included, then filters in JavaScript. Fine at
  current scale; it will need date-bounded queries or SQL aggregation as businesses accumulate
  years of data.
- **`period` is parsed but the response is period-independent** — the handler always returns
  today/month/year blocks.
- **Deposits are counted per booking**, and `Payment.bookingId` is unique, so at most one
  deposit contributes per booking.
- **`avgValue` rounds**, so summing average × count will not exactly reproduce earnings.
- **Previous-month maths uses JS Date arithmetic** (`new Date(year, month - 2, 1)`) in local
  server time before being formatted to MK — correct in practice because only the month/year
  parts are used.

## Gaps

- No per-staff or per-service revenue breakdown in the API (the query includes staff, but the
  response does not group by it).
- No export (CSV/PDF).
- No caching — every dashboard load re-reads the full history.

## Related

[[Deposits-and-Payments]] · [[Timezone-and-Localization]] · [[Subscriptions-and-Payouts]] · [[Roles-and-Permissions]]
