---
title: API Surface
type: architecture
status: active
created: 2026-07-27
updated: 2026-11-27
tags: [api]
source:
  - apps/api/src/app.ts
  - apps/api/src/routes
related:
  - "[[System-Architecture]]"
  - "[[Roles-and-Permissions]]"
  - "[[Security-Controls]]"
---

# API Surface

> Complete endpoint map. Base path `/api/v1`. Every response uses the
> `{ success, data }` / `{ success, error }` envelope.

## Routers and their guards

| Mount | Router | Applied to every route |
|---|---|---|
| `/api/v1/auth` | `authRouter` | none by default; `authenticate` per-route |
| `/api/v1/registrations` | `registrationRouter` | none — public, rate-limited |
| `/api/v1/public` | `publicRouter` | none — public |
| `/api/v1/public/upload` | `uploadRouter` | none — rate-limited |
| `/api/v1/client` | `clientRouter` | `authenticate` + `requireRole(clientAdmin, clientManager)` + `tenantGuard` |
| `/api/v1/internal` | `internalRouter` | `authenticate` + `requireRole(internalAdmin, internalManager)` |

Plus two health endpoints outside `/api/v1`, both unauthenticated:

| Endpoint | Asks | Queries the database? | Codes |
|---|---|---|---|
| `GET /health` | Is the process alive? | **No, by design** | **always 200** while the process is up |
| `GET /health/ready` | Can it serve real traffic? | One `SELECT 1`, cached 60 s, 8 s timeout | 200 `ready` · **503** `degraded` |

`/health` returns `{ status, ts, database }`, where `database` is `{ state, lastOkAt,
lastErrorAt, lastErrorCode, errorsRecent, windowMinutes }` and `state` is `ok` / `failing` /
`unknown`. It is built from observations the process already made — the boot `$connect()` and
failures passing through the global error handler — so it costs no query. **It returns 200 even
when `state` is `failing`**: Railway's healthcheck points here, and a failing healthcheck would
block a deploy and loop the container during a database outage.

`/health/ready` adds `database.probe` = `{ ok, at, cached, error? }` and is the one to point an
uptime monitor at. Do not point Railway's healthcheck at it, and on the Neon free plan do not poll
it faster than hourly — each probe wakes the compute.
→ [[2026-11-27-health-reports-database-reachability]]

---

## `/api/v1/auth`

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/login` | — | Rate-limited 10/15min per IP+email |
| POST | `/forgot-password` | — | **Always 200**, same body, registered or not — otherwise it enumerates accounts. 5/h per IP+email |
| POST | `/reset-password` | — | `{ token, newPassword }`. Named failures: `RESET_TOKEN_EXPIRED` / `_USED` / `_INVALID`. Revokes every refresh token. 10/15min per IP |
| POST | `/refresh` | — | Rotates the token pair |
| POST | `/logout` | — | Best-effort revoke |
| GET | `/me` | ✅ | Returns `twoFactorConfigured`, never the secret |
| PATCH | `/me` | ✅ | Name, email, password, avatar flag — audited |
| POST | `/me/onboarding-complete` | ✅ | Sets the timestamp once |
| POST | `/verify-2fa` | — | Needs the `tempToken` from login |
| GET | `/2fa/setup` | ✅ | Returns QR data URL + secret |
| POST | `/2fa/verify-setup` | ✅ | Confirms and enables |

→ [[Authentication-and-2FA]]

## `/api/v1/registrations`

| Method | Path | Notes |
|---|---|---|
| POST | `/` | Public business application. 5/day per IP |

→ [[Business-Registration-Lifecycle]]

## `/api/v1/public`

| Method | Path | Notes |
|---|---|---|
| GET | `/businesses/search` | `?q=&limit=` — approved only, limit clamped 1–50 |
| GET | `/businesses/:slug` | Profile + services + staff + hours + reviews + avg rating |
| GET | `/businesses/:slug/availability` | `?serviceId=&date=&staffId=` — **approved and online booking on**, else 404 / 403 `ONLINE_BOOKING_DISABLED` |
| GET | `/homepage-config` | Singleton display config |
| GET | `/subscription-models` | Active, unexpired plans |
| POST | `/otp/send` | 5/10min per IP; 3/10min per phone |
| POST | `/otp/verify` | 20/10min per IP+phone → returns `bookingToken` |
| POST | `/bookings` | Needs `bookingToken`. 10/hour per IP. Same `checkBookable()` guard |
| POST | `/bookings/deposit` | No OTP; requires a deposit-enabled service. Same guard |
| DELETE | `/bookings/:token` | Customer self-cancel — the web landing page is `/cancel/{token}` |
| POST | `/upload/logo` | multipart; 2 MB; JPEG/PNG/WebP/GIF; 20/15min per IP |

→ [[Public-Booking-Flow]] · [[OTP-Verification]]

## `/api/v1/client`

All require client role + business scope. **`clientAdmin` only** where marked 🔒.

### Business profile
| Method | Path | |
|---|---|---|
| GET | `/business` | |
| PATCH | `/business` | 🔒 |
| POST | `/business/calendar-sync` | 🔒 iCal import, SSRF-guarded |

### Services
| Method | Path | |
|---|---|---|
| GET | `/services`, `/services/:id` | |
| POST | `/services` | 🔒 |
| PATCH | `/services/:id` | 🔒 |
| DELETE | `/services/:id` | 🔒 soft |
| PUT | `/services/reorder` | 🔒 |

### Staff
| Method | Path | |
|---|---|---|
| GET | `/staff`, `/staff/:id`, `/staff/:id/schedule` | |
| POST | `/staff` | 🔒 |
| PATCH | `/staff/:id` | 🔒 |
| DELETE | `/staff/:id` | 🔒 |
| PUT | `/staff/:id/schedule` | 🔒 |

### Hours, deposits, closures
| Method | Path | |
|---|---|---|
| GET | `/business/hours` | |
| PUT | `/business/hours` | 🔒 |
| GET / PUT | `/business/deposit` | 🔒 |
| GET | `/business/closures` | |
| POST | `/business/closures` | 🔒 |
| DELETE | `/business/closures/:id` | 🔒 |

### Appointments
| Method | Path | |
|---|---|---|
| GET | `/appointments` | |
| POST | `/appointments` | Manual add — OTP bypassed |
| PATCH | `/appointments/:id` | Edit / reschedule / cancel |
| DELETE | `/appointments/:id` | Quiet cancel, no penalty |

### Other
| Method | Path | |
|---|---|---|
| GET | `/analytics` | 🔒 `?period=month\|year\|all` |
| GET / PUT | `/subscription` | |
| GET | `/audit-logs` | Scoped to this business |
| GET | `/notifications`, `/notifications/bell` | |
| POST | `/notifications/:id/read`, `/notifications/read-all` | |

→ [[Manual-Booking-and-Rescheduling]] · [[Services-and-Staff]] · [[Analytics]]

## `/api/v1/internal`

All require an internal role. **`internalAdmin` only** where marked 🔐.

### Registrations & businesses
| Method | Path | |
|---|---|---|
| GET | `/registrations`, `/registrations/:id` | |
| PATCH | `/registrations/:id` | Approve / suspend |
| PATCH | `/registrations/:id/featured` | |
| PUT | `/registrations/:id/subscription` | |
| PATCH | `/registrations/:id/2fa` | 🔐 |
| POST | `/registrations/:id/2fa/reset` | 🔐 |
| GET | `/businesses`, `/businesses/:id` | With computed onboarding status |
| PATCH | `/businesses/:id` | |
| POST | `/businesses` | Admin-created business |
| GET | `/businesses/:id/deposit-summary` | Reconciliation |

### Appointments & dashboards
| Method | Path | Notes |
|---|---|---|
| GET | `/appointments` | |
| PATCH | `/appointments/:id` | Reschedule / edit / cancel. Narrower than its client twin: time, customer and notes only — **no** `staffId`, `serviceId` or `durationMinutes` → [[Backlog]] DISC-21. A move is held to the booking's own `allowDoubleBooking` and may return 409 `SLOT_CONFLICT` → [[ADR-0009-Internal-Writes-Respect-Business-Policy]] |
| GET | `/dashboard`, `/dashboard/trends`, `/dashboard/booking-trends` | |

### Money
| Method | Path |
|---|---|
| GET | `/subscriptions` |
| GET / POST | `/payouts` |

### Users & support
| Method | Path | |
|---|---|---|
| POST | `/impersonate` | 🔐 |
| POST | `/users/:userId/reset-password` | 🔐 *when the target is an internal user* |

### Notifications
| Method | Path |
|---|---|
| GET | `/notifications`, `/notifications/bell` |
| POST | `/notifications` |
| PATCH | `/notifications/:id` |
| POST | `/notifications/:id/read`, `/notifications/read-all` |

### Config
| Method | Path | |
|---|---|---|
| GET / PUT | `/config/homepage` | |
| GET / POST | `/config/subscription-models` | |
| GET / PUT / DELETE | `/config/subscription-models/:id` | |
| PUT | `/config/subscription-models/reorder` | |
| GET / PATCH | `/config/platform` | 🔐 `twoFaTrustDays` |

### Audit
| Method | Path | |
|---|---|---|
| GET | `/audit-logs` | |
| DELETE | `/audit-logs/:id` | 🔐 |

→ [[Impersonation-Ghost-Mode]] · [[Audit-Logging]] · [[Subscriptions-and-Payouts]]

---

## Error codes

| Code | HTTP | Meaning |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Zod rejection; `details` carries the flattened errors |
| `INVALID_PHONE` | 400 | Not a valid MK number |
| `NO_DEPOSIT` | 400 | Service has no deposit configured |
| `INVALID_URL` | 400 | Calendar URL rejected by the SSRF guard |
| `UNAUTHORIZED` | 401 | Missing/invalid token |
| `INVALID_CREDENTIALS` | 401 | Wrong email or password |
| `INVALID_TOKEN` | 401 | Bad booking token, refresh token, or 2FA temp token |
| `INVALID_OTP` | 401 | Wrong or expired code |
| `INVALID_2FA_CODE` | 401 | Wrong TOTP |
| `FORBIDDEN` | 403 | Role or tenant scope failure |
| `ACCOUNT_BANNED` / `PHONE_BANNED` | 403 | Banned identity |
| `NOT_FOUND` | 404 | Missing — or belongs to another tenant |
| `ALREADY_EXISTS` / `EMAIL_TAKEN` | 409 | Uniqueness conflict |
| `SLOT_CONFLICT` | 409 | Slot taken since it was offered |
| `RATE_LIMITED` | 429 | Too many requests |
| `OTP_FAILED` | 429 | Per-phone OTP cap or ban |
| `UPLOAD_FAILED` / `SYNC_ERROR` | 502 | Upstream failure |
| `INTERNAL_ERROR` | 500 | Anything unhandled |

## Related

[[System-Architecture]] · [[Roles-and-Permissions]] · [[Security-Controls]]
