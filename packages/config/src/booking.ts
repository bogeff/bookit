// OTP
export const OTP_TTL_MINUTES = 10;
export const OTP_CODE_LENGTH = 6;
export const OTP_MAX_SENDS_PER_PHONE_PER_WINDOW = 3;
export const OTP_RATE_WINDOW_MINUTES = 10;

// Booking
export const MAX_ADVANCE_BOOKING_DAYS = 90; // customers can book up to 90 days ahead
export const BOOKING_TOKEN_TTL_MINUTES = 15; // single-use token after OTP verify

// Cancellation time windows (in hours before appointment)
export const CANCELLATION_FREE_WINDOW_HOURS = 24;       // > 24h = free cancel
export const CANCELLATION_PENALTY_WINDOW_HOURS = 12;    // 12–24h = configurable penalty
// < 12h = full amount charged (no-show)

// Default penalty percent for the 12–24h window when a business hasn't
// configured a custom value. Per CLAUDE.md this is configurable in Phase 5;
// until then every cancellation in this window charges 50% of the service
// price. Centralised here so booking.service and any UI display match.
export const CANCELLATION_LATE_PENALTY_PERCENT_DEFAULT = 50;

// Reminders
export const REMINDER_24H_BEFORE = 24;  // hours before appointment
export const REMINDER_1H_BEFORE = 1;    // hours before appointment

// ── In-process worker polls ───────────────────────────────────────────────────
// Every poll wakes the database, and Neon suspends an idle compute after five
// minutes — so a five-minute poll holds the compute open 24/7. That is what
// exhausted the Neon free-plan allowance and took the production database
// offline on 2026-11-17 — on the `dev` branch, whose compute never slept.
// Production's image predates this worker; the two branches shared one
// project's 100 CU-hours, which is how dev's compute suspended production's.
// The first release that carries it to production is the moment of risk.
// Both defaults are therefore well clear of the suspend window, and
// `REMINDER_QUEUE_POLL_MINUTES` / `ONBOARDING_SLA_POLL_MINUTES` in the
// environment override them; `0` switches that worker off entirely.
// → 2026-11-27-single-production-environment
export const REMINDER_QUEUE_POLL_MINUTES = 15;
export const ONBOARDING_SLA_POLL_MINUTES = 1440; // once a day; it checks a deadline in days

// Rate limiting (requests per window per IP)
export const RATE_LIMIT_BOOKING_CREATE = { max: 10, windowMinutes: 60 };
export const RATE_LIMIT_LOGIN = { max: 10, windowMinutes: 60 };
