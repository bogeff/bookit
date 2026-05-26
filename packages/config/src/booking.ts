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
export const REMINDER_QUEUE_POLL_MINUTES = 5;

// Rate limiting (requests per window per IP)
export const RATE_LIMIT_BOOKING_CREATE = { max: 10, windowMinutes: 60 };
export const RATE_LIMIT_LOGIN = { max: 10, windowMinutes: 60 };
