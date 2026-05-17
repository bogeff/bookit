import { describe, it, expect } from "vitest";
import { generateSlots } from "./slots";
import type { BusinessHours, StaffMember, StaffScheduleOverride, ExistingBooking } from "./slots";

// May 17, 2026 = Sunday (dayOfWeek 0) — not in business hours below
// May 18, 2026 = Monday (dayOfWeek 1)
// May 19, 2026 = Tuesday (dayOfWeek 2)

const BUSINESS_HOURS: BusinessHours[] = [
  { dayOfWeek: 1, openTime: "09:00", closeTime: "17:00" }, // Monday
  { dayOfWeek: 2, openTime: "09:00", closeTime: "17:00" }, // Tuesday
];

const ALICE: StaffMember = { id: "staff-alice", name: "Alice" };
const BOB: StaffMember = { id: "staff-bob", name: "Bob" };

describe("generateSlots", () => {
  it("returns empty array when business is closed on that day", () => {
    // 2026-05-17 is Sunday — not in BUSINESS_HOURS
    const result = generateSlots({
      date: "2026-05-17",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    expect(result).toEqual([]);
  });

  it("returns empty array when staff list is empty", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    expect(result).toEqual([]);
  });

  it("generates the correct number of slots for a working day", () => {
    // Monday 09:00–17:00 with 60-min service → 8 slots
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    expect(result).toHaveLength(8);
  });

  it("includes staffId and staffName in each slot", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    expect(result[0].staffId).toBe("staff-alice");
    expect(result[0].staffName).toBe("Alice");
  });

  it("slot end is exactly serviceDuration minutes after start", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    const first = result[0];
    const diff = new Date(first.end).getTime() - new Date(first.start).getTime();
    expect(diff).toBe(60 * 60 * 1000);
  });

  it("skips a staff member marked as off via override", () => {
    const override: StaffScheduleOverride = {
      staffId: "staff-alice",
      date: "2026-05-18",
      openTime: null,
      closeTime: null,
    };
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [override],
      existingBookings: [],
      breaks: [],
    });
    expect(result).toEqual([]);
  });

  it("uses staff override hours instead of business hours", () => {
    const override: StaffScheduleOverride = {
      staffId: "staff-alice",
      date: "2026-05-18",
      openTime: "14:00",
      closeTime: "16:00",
    };
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [override],
      existingBookings: [],
      breaks: [],
    });
    // 14:00–16:00 with 60-min service → 2 slots
    expect(result).toHaveLength(2);
  });

  it("excludes slots that overlap with a break", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [{ startTime: "12:00", endTime: "13:00" }],
    });
    // 8 slots - 1 blocked by break = 7
    expect(result).toHaveLength(7);
    const starts = result.map((s) => s.start);
    expect(starts.some((s) => s.includes("T12:00"))).toBe(false);
  });

  it("excludes slots that conflict with an existing booking", () => {
    const booking: ExistingBooking = {
      staffId: "staff-alice",
      startTime: new Date("2026-05-18T10:00:00Z"),
      endTime: new Date("2026-05-18T11:00:00Z"),
    };
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [booking],
      breaks: [],
    });
    // 8 slots - 1 booked = 7
    expect(result).toHaveLength(7);
    const starts = result.map((s) => s.start);
    expect(starts.some((s) => s.includes("T10:00"))).toBe(false);
  });

  it("booking conflict only applies to the matched staff member", () => {
    const booking: ExistingBooking = {
      staffId: "staff-alice",
      startTime: new Date("2026-05-18T10:00:00Z"),
      endTime: new Date("2026-05-18T11:00:00Z"),
    };
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE, BOB],
      staffOverrides: [],
      existingBookings: [booking],
      breaks: [],
    });
    // Alice: 7 slots (one booked), Bob: 8 slots = 15
    expect(result).toHaveLength(15);
  });

  it("returns slots for multiple staff members", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE, BOB],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    expect(result).toHaveLength(16); // 8 × 2 staff
  });

  it("sorts results by start time first, then staff name", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      // Bob listed first, but Alice (A) sorts before Bob (B) alphabetically
      staff: [BOB, ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    const firstTwo = result.slice(0, 2);
    expect(firstTwo[0].staffName).toBe("Alice");
    expect(firstTwo[1].staffName).toBe("Bob");
  });

  it("returns no slots when service is longer than business hours", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 600, // 10 hours; business only open 8 hours
      slotIntervalMinutes: 600,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    expect(result).toEqual([]);
  });

  it("slot start times are valid ISO 8601 strings", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    result.forEach((slot) => {
      expect(slot.start).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.000Z$/);
      expect(slot.end).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.000Z$/);
    });
  });
});
