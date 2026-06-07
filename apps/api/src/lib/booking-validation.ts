import { z } from "zod";

export const customerNameSchema = z
  .string()
  .min(1)
  .max(30)
  .regex(/^[\p{L}\s]+$/u, "Name must contain only letters and spaces")
  .refine((s) => s.trim().length > 0, "Name cannot be only whitespace");

export const customerPhoneSchema = z
  .string()
  .regex(/^07\d{7}$/, "Phone must be exactly 9 digits and start with 07");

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
