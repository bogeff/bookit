import { prisma } from "../lib/prisma";
import { generateSlots, type BusinessHours, type StaffMember, type StaffScheduleOverride, type ExistingBooking } from "@bookit/utils";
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

const BUSINESS_TZ = "Europe/Skopje";

// Returns the UTC+X offset in minutes for BUSINESS_TZ on the given date.
// Uses noon UTC as probe to avoid DST-boundary ambiguity.
function getTZOffsetMinutes(dateStr: string): number {
  const probe = new Date(`${dateStr}T12:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(probe);
  const h = parseInt(parts.find((p) => p.type === "hour")!.value, 10);
  const m = parseInt(parts.find((p) => p.type === "minute")!.value, 10);
  return h * 60 + m - 12 * 60; // e.g. 120 for UTC+2
}

// Convert "HH:MM" local Skopje time → "HH:MM" UTC given the offset in minutes.
function toUTC(localTime: string, offsetMinutes: number): string {
  const [h, m] = localTime.split(":").map(Number);
  const utcMins = ((h * 60 + m - offsetMinutes) % 1440 + 1440) % 1440;
  return `${String(Math.floor(utcMins / 60)).padStart(2, "0")}:${String(utcMins % 60).padStart(2, "0")}`;
}

export async function getAvailability(input: GetAvailabilityInput): Promise<AvailableSlot[]> {
  const { businessId, serviceId, date, staffId } = input;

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

  const tzOffset = getTZOffsetMinutes(date);

  // Get business hours — stored as local Skopje time, convert to UTC for slot math
  const dbHours = await prisma.businessHours.findMany({
    where: { businessId },
  });
  const businessHours: BusinessHours[] = dbHours.map((h) => ({
    dayOfWeek: DAY_MAP[h.dayOfWeek] ?? 0,
    openTime: toUTC(h.openTime, tzOffset),
    closeTime: toUTC(h.closeTime, tzOffset),
  }));

  // Get breaks — also local Skopje time, convert to UTC
  const dbBreaks = await prisma.businessBreak.findMany({
    where: { businessId },
  });
  const breaks = dbBreaks.map((b) => ({
    startTime: toUTC(b.startTime, tzOffset),
    endTime: toUTC(b.endTime, tzOffset),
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

  // Get staff members
  const staffWhere: Record<string, unknown> = { businessId, isActive: true };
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
    openTime: o.openTime ? toUTC(o.openTime, tzOffset) : null,
    closeTime: o.closeTime ? toUTC(o.closeTime, tzOffset) : null,
  }));

  // Get existing bookings for this date (all non-cancelled)
  const dayStart = new Date(`${date}T00:00:00Z`);
  const dayEnd = new Date(`${date}T23:59:59Z`);

  const dbBookings = await prisma.booking.findMany({
    where: {
      businessId,
      staffId: { in: staff.map((s) => s.id) },
      startTime: { gte: dayStart },
      endTime: { lte: dayEnd },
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
  const available = generateSlots({
    date,
    serviceDurationMinutes: service.durationMinutes,
    slotIntervalMinutes,
    businessHours,
    staff,
    staffOverrides,
    existingBookings,
    breaks,
  });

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
