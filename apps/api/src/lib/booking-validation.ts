import { z } from "zod";
import { normalizePhone, isValidMKPhone } from "@bookit/utils";

export const customerNameSchema = z
  .string()
  .min(1)
  .max(30)
  .regex(/^[\p{L}\s]+$/u, "Name must contain only letters and spaces")
  .refine((s) => s.trim().length > 0, "Name cannot be only whitespace");

export const customerPhoneSchema = z
  .string()
  .regex(/^07\d{7}$/, "Phone must be exactly 9 digits and start with 07");

// ─────────────────────────────────────────────────────────────────────────────
// The *stored* form of a customer phone. Parsing returns E.164, so a handler
// physically cannot forget to normalise — which is the whole bug this fixes.
//
// `customerPhoneSchema` above guards the two public booking paths and is
// mobile-only, because an OTP has to arrive at the number. The staff-side paths
// are deliberately wider: the phone rings, the owner writes down whatever the
// caller gives, and nothing texts a manually added booking unless staff ask for
// it. A walk-in leaving a landline must not be rejected. So this accepts every
// local shape `normalizePhone()` understands — `07…`, `0…`, `+389…`, `00389…`,
// bare `7…` — and canonicalises all of them to `+389XXXXXXXX`.
//
// **The refine is load-bearing, not belt-and-braces.** `normalizePhone()`'s
// final branch assumes a bare local number and prepends `+389` to whatever
// digits it was handed, so a foreign number or a fat-fingered entry becomes a
// confidently wrong E.164 string rather than an error. Re-checking the *result*
// with isValidMKPhone is what turns those into a 400 instead of a row that
// looks canonical and is not.
//
// → FIX-33. Before this, three of the five write paths for
//   `bookings.customer_phone` stored the raw request body, so `070123456` and
//   `+38970123456` were two different customers.
// ─────────────────────────────────────────────────────────────────────────────

export const customerPhoneStoredSchema = z
  .string()
  .min(1)
  .transform(normalizePhone)
  .refine(isValidMKPhone, "Phone must be a valid Macedonian number");

// Statuses that occupy a slot. Cancelled/completed bookings never conflict with
// a new booking attempt.
export const ACTIVE_BOOKING_STATUSES = ["pending", "confirmed"] as const;

// Prisma `where` fragment matching any active booking for `staffId` whose span
// overlaps [startTime, endTime). Two half-open intervals overlap when each
// starts strictly before the other ends:
//   existing.start < newEnd  AND  existing.end > newStart
// Back-to-back bookings (touching exactly at a boundary) do NOT conflict. This
// is the booking-time mirror of the availability fit-check in
// `@bookit/utils` generateSlots, so the public slot picker never offers a slot
// that createBooking would then reject.
//
// `excludeBookingId` skips a specific booking — pass the booking being
// rescheduled so it never counts as conflicting with its own old slot.
export function slotConflictWhere(
  staffId: string,
  startTime: Date,
  endTime: Date,
  excludeBookingId?: string,
) {
  return {
    staffId,
    status: { in: [...ACTIVE_BOOKING_STATUSES] },
    startTime: { lt: endTime },
    endTime: { gt: startTime },
    ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Whether a business is open to taking bookings over the public site right now.
//
// `status === "approved"` and `isOnlineBookingEnabled` answer two different
// questions: the first is whether Calendra lets this business trade at all, the
// second is whether the business itself currently wants online reservations.
// The public endpoints used to check only the first, so the switch merely hid
// the business from the homepage listing — anyone holding a direct link could
// still book it. → DISC-11
//
// Returns null when bookable, or the reason it is not.
// ─────────────────────────────────────────────────────────────────────────────

export type BookabilityFailure = "NOT_FOUND" | "ONLINE_BOOKING_DISABLED";

export function checkBookable(
  business: { status: string; isOnlineBookingEnabled: boolean } | null
): BookabilityFailure | null {
  if (!business || business.status !== "approved") return "NOT_FOUND";
  if (!business.isOnlineBookingEnabled) return "ONLINE_BOOKING_DISABLED";
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Is this start time inside the window a customer may book?
//
// MAX_ADVANCE_BOOKING_DAYS has been declared in @bookit/config since the
// beginning and enforced nowhere, so a customer could request a slot years
// out — and nothing rejected a slot in the past either. → IMP-04, IMP-05
//
// This guards the *public* paths only. Staff adding a booking by hand are
// deliberately unrestricted: the phone rings and the owner says yes, whether
// that is for this evening or next year. → Manual-Booking-and-Rescheduling
//
// Returns null when the time is bookable, or the reason it is not.
// ─────────────────────────────────────────────────────────────────────────────

export type BookingWindowFailure = "IN_THE_PAST" | "TOO_FAR_AHEAD";

export function checkBookingWindow(
  startTime: Date,
  maxAdvanceDays: number,
  now: Date = new Date()
): BookingWindowFailure | null {
  if (startTime.getTime() <= now.getTime()) return "IN_THE_PAST";

  const horizon = new Date(now.getTime());
  horizon.setUTCDate(horizon.getUTCDate() + maxAdvanceDays);
  // The horizon is the END of that day, so "90 days ahead" includes all of
  // the 90th day rather than cutting off at the current time of day.
  horizon.setUTCHours(23, 59, 59, 999);
  if (startTime > horizon) return "TOO_FAR_AHEAD";

  return null;
}
