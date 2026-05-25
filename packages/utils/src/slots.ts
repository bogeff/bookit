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
  // Granularity: how far apart candidate slot starts are within a free interval.
  // Typically the duration of the business's shortest active service — this
  // surfaces every placement where the chosen service fits, so a 30-min service
  // in a 45-min gap shows both 10:15 and 10:30 (not just 10:15) when the
  // shortest service is 15 min.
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

// Subtract sorted blockers from [openMin, closeMin] and return the remaining
// free intervals. Handles overlapping/adjacent blockers and blockers that
// extend outside the open window.
function computeFreeIntervals(
  openMin: number,
  closeMin: number,
  blockers: Array<{ start: number; end: number }>,
): Array<{ start: number; end: number }> {
  const sorted = [...blockers].sort((a, b) => a.start - b.start);
  const free: Array<{ start: number; end: number }> = [];
  let cursor = openMin;

  for (const b of sorted) {
    const bStart = Math.max(b.start, openMin);
    const bEnd = Math.min(b.end, closeMin);
    if (bEnd <= bStart) continue; // blocker entirely outside the open window
    if (bEnd <= cursor) continue; // already consumed
    if (bStart > cursor) free.push({ start: cursor, end: bStart });
    cursor = Math.max(cursor, bEnd);
    if (cursor >= closeMin) break;
  }

  if (cursor < closeMin) free.push({ start: cursor, end: closeMin });
  return free;
}

// Pure function — no DB calls. Returns sorted available slots for a given date.
// Algorithm: for each staff member, build the open window, subtract breaks +
// existing bookings to get free intervals, then within each free interval emit
// candidate starts at interval_start + n*slotIntervalMinutes while the slot
// still fits (start + serviceDurationMinutes ≤ interval_end). This is the
// "gap-fill" approach — candidates anchor to the free interval's start, so a
// booking ending at 10:15 immediately opens 10:15 as a candidate (rather than
// snapping to a global grid aligned to business open time).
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

    const staffBookings = existingBookings
      .filter((b) => b.staffId === member.id)
      .map((b) => ({
        start: b.startTime.getUTCHours() * 60 + b.startTime.getUTCMinutes(),
        end: b.endTime.getUTCHours() * 60 + b.endTime.getUTCMinutes(),
      }));

    const freeIntervals = computeFreeIntervals(
      openMin,
      closeMin,
      [...breakRanges, ...staffBookings],
    );

    for (const interval of freeIntervals) {
      let slotStart = interval.start;
      while (slotStart + serviceDurationMinutes <= interval.end) {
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

        slotStart += slotIntervalMinutes;
      }
    }
  }

  // Sort by start time, then staff name
  slots.sort((a, b) => a.start.localeCompare(b.start) || a.staffName.localeCompare(b.staffName));

  return slots;
}
