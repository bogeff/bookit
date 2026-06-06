import type { AvailableSlot } from "@bookit/types";
import { addMinutes } from "./datetime";

export interface BusinessHours {
  dayOfWeek: number; // 0 = Sunday, 1 = Monday, ... 6 = Saturday
  openTime: string;  // "HH:MM"
  closeTime: string; // "HH:MM"
}

export interface StaffScheduleOverride {
  staffId: string;
  date: string;      // "YYYY-MM-DD" — if set, overrides business hours for that day
  openTime: string | null;  // null = staff is off that day
  closeTime: string | null;
}

export interface ExistingBooking {
  staffId: string;
  startTime: Date;
  endTime: Date;
}

export interface StaffMember {
  id: string;
  name: string;
}

export interface GenerateSlotsInput {
  date: string;              // "YYYY-MM-DD" — the day to generate slots for
  serviceDurationMinutes: number;
  // Granularity: how far apart candidate slot starts are. Anchored at the
  // business open time and stepping by this value. Typically the duration of
  // the business's shortest active service, so every grid position a customer
  // expects to see is offered (e.g. a 15-min grid shows 10:00, 10:15, 10:30…).
  slotIntervalMinutes: number;
  businessHours: BusinessHours[];
  staff: StaffMember[];
  staffOverrides: StaffScheduleOverride[];
  existingBookings: ExistingBooking[];
  // Breaks: time ranges where no bookings are possible (e.g. lunch)
  breaks: Array<{ startTime: string; endTime: string }>;
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

// Pure function — no DB calls. Returns sorted available slots for a given date.
//
// Algorithm: for each staff member, build the open window (business hours, or a
// staff override for the day). Candidate start times sit on a fixed grid
// anchored at the open time and stepping by slotIntervalMinutes, for as long as
// the service still fits before close (start + serviceDurationMinutes ≤ close).
//
// A candidate is unavailable ONLY when its start time falls inside a blocker —
// an existing booking for that staff member, or a business break — using a
// half-open test: blocker.start ≤ start < blocker.end. The candidate service's
// own duration is intentionally NOT projected backwards: booking 10:00 for a
// 30-min service blocks 10:00 and 10:15 (the grid cells the booking covers),
// not the 09:30/09:45 lead-up. Overflow of a candidate into a later booking,
// break, or the close time is allowed for now — we do not subtract duration to
// guard against it. (Forward fit before close is still required so we never
// offer a start whose service would run past closing.)
export function generateSlots(input: GenerateSlotsInput): AvailableSlot[] {
  const {
    date,
    serviceDurationMinutes,
    slotIntervalMinutes,
    businessHours,
    staff,
    staffOverrides,
    existingBookings,
    breaks,
  } = input;

  if (slotIntervalMinutes <= 0 || serviceDurationMinutes <= 0) return [];

  const dayDate = new Date(`${date}T00:00:00Z`);
  const dayOfWeek = dayDate.getUTCDay();

  const businessDay = businessHours.find((h) => h.dayOfWeek === dayOfWeek);
  if (!businessDay) return []; // business closed that day

  const breakRanges = breaks.map((b) => ({
    start: timeToMinutes(b.startTime),
    end: timeToMinutes(b.endTime),
  }));

  const slots: AvailableSlot[] = [];

  for (const member of staff) {
    // Check for a staff override on this date
    const override = staffOverrides.find(
      (o) => o.staffId === member.id && o.date === date
    );

    let openMin: number;
    let closeMin: number;

    if (override) {
      if (override.openTime === null || override.closeTime === null) continue; // staff off
      openMin = timeToMinutes(override.openTime);
      closeMin = timeToMinutes(override.closeTime);
    } else {
      openMin = timeToMinutes(businessDay.openTime);
      closeMin = timeToMinutes(businessDay.closeTime);
    }

    if (closeMin <= openMin) continue;

    // Blockers for this staff member: business breaks + their own bookings.
    // A candidate is dropped only when its start falls inside one of these.
    const blockers = [
      ...breakRanges,
      ...existingBookings
        .filter((b) => b.staffId === member.id)
        .map((b) => ({
          start: b.startTime.getUTCHours() * 60 + b.startTime.getUTCMinutes(),
          end: b.endTime.getUTCHours() * 60 + b.endTime.getUTCMinutes(),
        })),
    ];

    for (
      let slotStart = openMin;
      slotStart + serviceDurationMinutes <= closeMin;
      slotStart += slotIntervalMinutes
    ) {
      // Unavailable only if the start time lands inside a booking/break.
      const blocked = blockers.some(
        (b) => slotStart >= b.start && slotStart < b.end,
      );
      if (blocked) continue;

      const startDate = new Date(
        `${date}T${String(Math.floor(slotStart / 60)).padStart(2, "0")}:${String(slotStart % 60).padStart(2, "0")}:00Z`,
      );
      const endDate = addMinutes(startDate, serviceDurationMinutes);

      slots.push({
        start: startDate.toISOString(),
        end: endDate.toISOString(),
        staffId: member.id,
        staffName: member.name,
      });
    }
  }

  // Sort by start time, then staff name
  slots.sort((a, b) => a.start.localeCompare(b.start) || a.staffName.localeCompare(b.staffName));

  return slots;
}
