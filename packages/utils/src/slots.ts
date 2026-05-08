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
  slotIntervalMinutes: number; // how often slots start, e.g. 30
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

    // Existing bookings for this staff on this date (in minutes from midnight UTC of date)
    const staffBookings = existingBookings
      .filter((b) => b.staffId === member.id)
      .map((b) => ({
        start: b.startTime.getUTCHours() * 60 + b.startTime.getUTCMinutes(),
        end: b.endTime.getUTCHours() * 60 + b.endTime.getUTCMinutes(),
      }));

    let cursor = openMin;
    while (cursor + serviceDurationMinutes <= closeMin) {
      const slotEnd = cursor + serviceDurationMinutes;

      // Check for break overlap
      const breakConflict = breakRanges.some(
        (br) => cursor < br.end && slotEnd > br.start
      );

      // Check for booking overlap
      const bookingConflict = staffBookings.some(
        (sb) => cursor < sb.end && slotEnd > sb.start
      );

      if (!breakConflict && !bookingConflict) {
        const startDate = new Date(`${date}T${String(Math.floor(cursor / 60)).padStart(2, "0")}:${String(cursor % 60).padStart(2, "0")}:00Z`);
        const endDate = addMinutes(startDate, serviceDurationMinutes);

        slots.push({
          start: startDate.toISOString(),
          end: endDate.toISOString(),
          staffId: member.id,
          staffName: member.name,
        });
      }

      cursor += slotIntervalMinutes;
    }
  }

  // Sort by start time, then staff name
  slots.sort((a, b) => a.start.localeCompare(b.start) || a.staffName.localeCompare(b.staffName));

  return slots;
}
