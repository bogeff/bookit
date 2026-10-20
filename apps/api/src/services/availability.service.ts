import { prisma } from "../lib/prisma";
import {
  generateSlots,
  mkLocalTimeToUtc,
  mkDayRangeUtc,
  daysAheadMK,
  type BusinessHours,
  type StaffMember,
  type StaffScheduleOverride,
  type ExistingBooking,
} from "@bookit/utils";
import { MAX_ADVANCE_BOOKING_DAYS } from "@bookit/config";
import type { AvailableSlot } from "@bookit/types";

interface GetAvailabilityInput {
  businessId: string;
  serviceId: string;
  date: string; // "YYYY-MM-DD"
  staffId?: string; // optional — filter to specific staff
}

const DAY_MAP: Record<string, number> = {
  SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3,
  THURSDAY: 4, FRIDAY: 5, SATURDAY: 6,
};

export async function getAvailability(
  input: GetAvailabilityInput,
  now: Date = new Date()
): Promise<AvailableSlot[]> {
  const { businessId, serviceId, date, staffId } = input;

  // The booking window. MAX_ADVANCE_BOOKING_DAYS has been declared in
  // @bookit/config since the beginning and enforced nowhere, so a customer
  // could request a slot years out. → IMP-04
  const daysAhead = daysAheadMK(date, now);
  if (daysAhead < 0 || daysAhead > MAX_ADVANCE_BOOKING_DAYS) return [];

  // Get service duration
  const service = await prisma.service.findFirst({
    where: { id: serviceId, businessId, isActive: true },
  });
  if (!service) return [];

  // Slot granularity = the shortest active service the business offers.
  // This ensures every valid placement is surfaced — e.g. a 30-min service in
  // a 45-min gap shows both 10:15 and 10:30 when the business also offers a
  // 15-min service. Services with custom slots (durationMinutes = 0) are
  // excluded; if none qualify, fall back to the chosen service's duration.
  const activeServices = await prisma.service.findMany({
    where: { businessId, isActive: true, durationMinutes: { gt: 0 } },
    select: { durationMinutes: true },
  });
  const slotIntervalMinutes = activeServices.length > 0
    ? Math.min(...activeServices.map((s) => s.durationMinutes))
    : service.durationMinutes;

  // Get business hours — stored as local Skopje time, convert to UTC for slot math
  const dbHours = await prisma.businessHours.findMany({
    where: { businessId },
  });
  const businessHours: BusinessHours[] = dbHours.map((h) => ({
    dayOfWeek: DAY_MAP[h.dayOfWeek] ?? 0,
    openTime: mkLocalTimeToUtc(h.openTime, date),
    closeTime: mkLocalTimeToUtc(h.closeTime, date),
  }));

  // Get breaks — also local Skopje time, convert to UTC
  const dbBreaks = await prisma.businessBreak.findMany({
    where: { businessId },
  });
  const breaks = dbBreaks.map((b) => ({
    startTime: mkLocalTimeToUtc(b.startTime, date),
    endTime: mkLocalTimeToUtc(b.endTime, date),
  }));

  // Check if this date falls within any blocked period (single-day or date range)
  const dateObj = new Date(`${date}T00:00:00.000Z`);
  const closure = await prisma.businessClosure.findFirst({
    where: {
      businessId,
      OR: [
        { endDate: null, date: dateObj },
        { endDate: { not: null, gte: dateObj }, date: { lte: dateObj } },
      ],
    },
  });
  if (closure) return [];

  // Get staff members — only those qualified to perform THIS service.
  // `StaffService` has always recorded who can do what; the engine ignored it
  // and offered every active staff member for every service. → IMP-03
  //
  // A service with no assignments yields no staff and therefore no slots,
  // which matches the public profile: it already hides a service whose
  // `staffServices` is empty.
  const staffWhere: Record<string, unknown> = {
    businessId,
    isActive: true,
    staffServices: { some: { serviceId } },
  };
  if (staffId) staffWhere.id = staffId;

  const dbStaff = await prisma.staffMember.findMany({
    where: staffWhere,
    select: { id: true, firstName: true, lastName: true },
  });

  const staff: StaffMember[] = dbStaff.map((s) => ({
    id: s.id,
    name: `${s.firstName} ${s.lastName}`,
  }));

  if (staff.length === 0) return [];

  // Get staff schedule overrides for this date
  const dbOverrides = await prisma.staffScheduleOverride.findMany({
    where: {
      staffId: { in: staff.map((s) => s.id) },
      date: new Date(date),
    },
  });

  const staffOverrides: StaffScheduleOverride[] = dbOverrides.map((o) => ({
    staffId: o.staffId,
    date,
    openTime: o.openTime ? mkLocalTimeToUtc(o.openTime, date) : null,
    closeTime: o.closeTime ? mkLocalTimeToUtc(o.closeTime, date) : null,
  }));

  // Get existing bookings overlapping this MK day (all non-cancelled).
  //
  // The window is the MK calendar day, not the UTC one — Skopje is UTC+1/+2,
  // so a UTC-day query drops the local evening. → FIX-04
  //
  // The test is overlap, not containment: a booking that starts inside the day
  // and ends after midnight still occupies this day's slots, and the old
  // `endTime <= dayEnd` would have missed it.
  const { start: dayStart, end: dayEnd } = mkDayRangeUtc(date);

  const dbBookings = await prisma.booking.findMany({
    where: {
      businessId,
      staffId: { in: staff.map((s) => s.id) },
      startTime: { lt: dayEnd },
      endTime: { gt: dayStart },
      status: { notIn: ["cancelled"] },
    },
    select: { staffId: true, startTime: true, endTime: true },
  });

  const existingBookings: ExistingBooking[] = dbBookings.map((b) => ({
    staffId: b.staffId,
    startTime: b.startTime,
    endTime: b.endTime,
  }));

  // Generate available slots using pure function from @bookit/utils
  const generated = generateSlots({
    date,
    serviceDurationMinutes: service.durationMinutes,
    slotIntervalMinutes,
    businessHours,
    staff,
    staffOverrides,
    existingBookings,
    breaks,
  });

  // Drop slots that have already started. Nothing stopped a booking in the
  // past: the engine generated this morning's 09:00 at 14:00 like any other
  // slot. → IMP-05
  //
  // They are dropped from the *available* set rather than removed outright,
  // so mergeWithDisabledGrid below re-adds them as disabled entries. The
  // customer still sees the full day, with the earlier part greyed out —
  // which reads as "too late" rather than "this business opens at 15:00".
  const available = generated.filter((slot) => new Date(slot.start) > now);

  // Build the response: dedupe available slots by start time (multi-staff would
  // otherwise yield duplicate entries — UI only shows one button per time), then
  // synthesize disabled entries for every natural-grid position the customer
  // would expect to see but can't book. The grid is anchored at business open
  // for the day and steps by slotIntervalMinutes within [open, close).
  return mergeWithDisabledGrid({
    date,
    serviceDurationMinutes: service.durationMinutes,
    slotIntervalMinutes,
    businessHours,
    available,
  });
}

interface MergeInput {
  date: string;
  serviceDurationMinutes: number;
  slotIntervalMinutes: number;
  businessHours: BusinessHours[];
  available: AvailableSlot[];
}

function mergeWithDisabledGrid(input: MergeInput): AvailableSlot[] {
  const { date, serviceDurationMinutes, slotIntervalMinutes, businessHours, available } = input;

  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  const businessDay = businessHours.find((h) => h.dayOfWeek === dayOfWeek);

  // Closed day → no grid, no disabled slots either; preserve "no slots" empty
  // state by returning only whatever generateSlots produced (which is [] here).
  if (!businessDay) return available;

  const byStart = new Map<string, AvailableSlot>();
  for (const slot of available) {
    if (!byStart.has(slot.start)) {
      byStart.set(slot.start, { ...slot, available: true });
    }
  }

  const [openH, openM] = businessDay.openTime.split(":").map(Number);
  const [closeH, closeM] = businessDay.closeTime.split(":").map(Number);
  const openMin = openH * 60 + openM;
  const closeMin = closeH * 60 + closeM;

  for (let m = openMin; m + serviceDurationMinutes <= closeMin; m += slotIntervalMinutes) {
    const hh = String(Math.floor(m / 60)).padStart(2, "0");
    const mm = String(m % 60).padStart(2, "0");
    const start = `${date}T${hh}:${mm}:00.000Z`;
    if (byStart.has(start)) continue;

    const endMin = m + serviceDurationMinutes;
    const endHh = String(Math.floor(endMin / 60)).padStart(2, "0");
    const endMm = String(endMin % 60).padStart(2, "0");
    byStart.set(start, {
      start,
      end: `${date}T${endHh}:${endMm}:00.000Z`,
      staffId: "",
      staffName: "",
      available: false,
    });
  }

  return [...byStart.values()].sort((a, b) => a.start.localeCompare(b.start));
}
