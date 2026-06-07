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

  // Regression: when interval != duration the cursor advances by the interval
  // but the slot occupies the full duration. A 60-min service with 30-min
  // intervals on a 9-17 day should yield 15 slots (last starts at 16:00).
  it("supports slot interval shorter than service duration", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 30,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    expect(result).toHaveLength(15); // 9:00, 9:30, …, 16:00
  });

  // Regression: a booking that ends exactly when a slot starts must not
  // block that slot — endTime is exclusive in the overlap check.
  it("does not block a slot that starts exactly when a booking ends", () => {
    const booking: ExistingBooking = {
      staffId: "staff-alice",
      startTime: new Date("2026-05-18T09:00:00Z"),
      endTime: new Date("2026-05-18T10:00:00Z"),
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
    // 9:00 is blocked, 10:00 is allowed
    const starts = result.map((s) => s.start);
    expect(starts.some((s) => s.includes("T09:00"))).toBe(false);
    expect(starts.some((s) => s.includes("T10:00"))).toBe(true);
  });

  // Fit-check: a 60-min service can't start anywhere its span would run into the
  // 09:30–10:00 booking. The whole 09:00–09:45 lead-up is unavailable; 10:00
  // (exactly when the booking ends) is the first bookable start.
  it("blocks every lead-up start whose service would run into the booking", () => {
    const booking: ExistingBooking = {
      staffId: "staff-alice",
      startTime: new Date("2026-05-18T09:30:00Z"),
      endTime: new Date("2026-05-18T10:00:00Z"),
    };
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 15,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [booking],
      breaks: [],
    });
    const starts = result.map((s) => s.start);
    expect(starts).not.toContain("2026-05-18T09:00:00.000Z"); // would overflow into the booking
    expect(starts).not.toContain("2026-05-18T09:15:00.000Z");
    expect(starts).not.toContain("2026-05-18T09:30:00.000Z");
    expect(starts).not.toContain("2026-05-18T09:45:00.000Z");
    expect(starts).toContain("2026-05-18T10:00:00.000Z"); // reopens at the booking's end
  });

  // Regression: breaks defined exactly on the slot boundary should not
  // accidentally drop the slot before them.
  it("allows a slot that ends exactly when a break begins", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [{ startTime: "10:00", endTime: "11:00" }],
    });
    const starts = result.map((s) => s.start);
    expect(starts.some((s) => s.includes("T09:00"))).toBe(true);
    expect(starts.some((s) => s.includes("T10:00"))).toBe(false);
    expect(starts.some((s) => s.includes("T11:00"))).toBe(true);
  });

  // Regression: a staff member whose override matches business hours exactly
  // should still produce the same number of slots as without the override.
  it("treats an override identical to business hours the same as no override", () => {
    const withOverride = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 60,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [{
        staffId: "staff-alice",
        date: "2026-05-18",
        openTime: "09:00",
        closeTime: "17:00",
      }],
      existingBookings: [],
      breaks: [],
    });
    expect(withOverride).toHaveLength(8);
  });

  // ─────────────────────────────────────────────────────────────────────
  // The gap between two bookings (10:15→11:00, a 45-min window) fills only with
  // starts whose full service span fits before the next booking. Longer
  // services shrink the gap from the right — they may NOT overflow past 11:00.
  // ─────────────────────────────────────────────────────────────────────
  describe("two bookings with a 10:15→11:00 gap (15-min grid)", () => {
    const GAP_BOOKINGS: ExistingBooking[] = [
      {
        staffId: "staff-alice",
        startTime: new Date("2026-05-18T10:00:00Z"),
        endTime: new Date("2026-05-18T10:15:00Z"),
      },
      {
        staffId: "staff-alice",
        startTime: new Date("2026-05-18T11:00:00Z"),
        endTime: new Date("2026-05-18T11:15:00Z"),
      },
    ];

    function startsInGap(serviceDurationMinutes: number): string[] {
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes,
        slotIntervalMinutes: 15, // shortest service is 15 min
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: GAP_BOOKINGS,
        breaks: [],
      });
      return result
        .map((s) => s.start)
        .filter((s) => s >= "2026-05-18T10:15:00.000Z" && s < "2026-05-18T11:00:00.000Z");
    }

    it("offers every free grid start in the 45-min gap for a 15-min service", () => {
      expect(startsInGap(15)).toEqual([
        "2026-05-18T10:15:00.000Z", // +15 = 10:30 ✓
        "2026-05-18T10:30:00.000Z", // +15 = 10:45 ✓
        "2026-05-18T10:45:00.000Z", // +15 = 11:00 ✓ (touches the next booking)
      ]);
    });

    it("drops the last start for a 30-min service (10:45+30 would overflow 11:00)", () => {
      expect(startsInGap(30)).toEqual([
        "2026-05-18T10:15:00.000Z", // +30 = 10:45 ✓
        "2026-05-18T10:30:00.000Z", // +30 = 11:00 ✓ (touches the next booking)
      ]);
    });

    it("offers only 10:15 for a 45-min service (fills the gap exactly)", () => {
      expect(startsInGap(45)).toEqual([
        "2026-05-18T10:15:00.000Z", // +45 = 11:00 ✓ (exact fit)
      ]);
    });

    it("offers nothing in the gap for a 60-min service (won't fit in 45 min)", () => {
      expect(startsInGap(60)).toEqual([]);
    });
  });

  // Snap-to-booking-end: under the old global-grid algorithm, a 30-min
  // service in a day with a single 10:00–10:15 booking would step
  // 9:00, 9:30, 10:00 (conflict), 10:30, … and miss 10:15. The gap-fill
  // algorithm anchors to the free interval's start, so 10:15 surfaces.
  it("offers 10:15 for a 30-min service when prior booking ends at 10:15", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 30,
      slotIntervalMinutes: 15,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [{
        staffId: "staff-alice",
        startTime: new Date("2026-05-18T10:00:00Z"),
        endTime: new Date("2026-05-18T10:15:00Z"),
      }],
      breaks: [],
    });
    const starts = result.map((s) => s.start);
    expect(starts).toContain("2026-05-18T10:15:00.000Z");
  });

  it("merges overlapping bookings into a single blocker", () => {
    // Bookings 10:00-10:45 and 10:30-11:00 → blocker 10:00-11:00
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 30,
      slotIntervalMinutes: 30,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [
        {
          staffId: "staff-alice",
          startTime: new Date("2026-05-18T10:00:00Z"),
          endTime: new Date("2026-05-18T10:45:00Z"),
        },
        {
          staffId: "staff-alice",
          startTime: new Date("2026-05-18T10:30:00Z"),
          endTime: new Date("2026-05-18T11:00:00Z"),
        },
      ],
      breaks: [],
    });
    const starts = result.map((s) => s.start);
    // First free interval [9:00, 10:00]: 9:00, 9:30
    // Second free interval [11:00, 17:00]: 11:00, 11:30, …, 16:30
    expect(starts).toContain("2026-05-18T09:00:00.000Z");
    expect(starts).toContain("2026-05-18T09:30:00.000Z");
    expect(starts).toContain("2026-05-18T11:00:00.000Z");
    // Nothing inside the merged blocker
    expect(starts).not.toContain("2026-05-18T10:00:00.000Z");
    expect(starts).not.toContain("2026-05-18T10:30:00.000Z");
  });

  it("returns no slots when slotIntervalMinutes is zero or negative", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 30,
      slotIntervalMinutes: 0,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    expect(result).toEqual([]);
  });

  it("back-to-back bookings leave no candidate between them", () => {
    // 10:00-10:30 and 10:30-11:00 → no gap between
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 15,
      slotIntervalMinutes: 15,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [
        {
          staffId: "staff-alice",
          startTime: new Date("2026-05-18T10:00:00Z"),
          endTime: new Date("2026-05-18T10:30:00Z"),
        },
        {
          staffId: "staff-alice",
          startTime: new Date("2026-05-18T10:30:00Z"),
          endTime: new Date("2026-05-18T11:00:00Z"),
        },
      ],
      breaks: [],
    });
    const starts = result.map((s) => s.start);
    expect(starts).not.toContain("2026-05-18T10:00:00.000Z");
    expect(starts).not.toContain("2026-05-18T10:15:00.000Z");
    expect(starts).not.toContain("2026-05-18T10:30:00.000Z");
    expect(starts).not.toContain("2026-05-18T10:45:00.000Z");
    // 11:00 must reappear immediately after the back-to-back block
    expect(starts).toContain("2026-05-18T11:00:00.000Z");
  });

  // ─────────────────────────────────────────────────────────────────────
  // Clipping: blockers extending outside the open window must be clipped
  // before the free-interval math, not treated literally.
  // ─────────────────────────────────────────────────────────────────────
  describe("blocker clipping", () => {
    it("clips a booking that starts before business open", () => {
      // Booking 08:30–09:30 with business open 09:00–17:00 → effective
      // blocker 09:00–09:30, so first free interval is [09:30, …]
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 30,
        slotIntervalMinutes: 30,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [{
          staffId: "staff-alice",
          startTime: new Date("2026-05-18T08:30:00Z"),
          endTime: new Date("2026-05-18T09:30:00Z"),
        }],
        breaks: [],
      });
      const starts = result.map((s) => s.start);
      expect(starts).not.toContain("2026-05-18T09:00:00.000Z");
      expect(starts[0]).toBe("2026-05-18T09:30:00.000Z");
    });

    it("clips a booking that extends past business close", () => {
      // Booking 16:30–17:30 with business close 17:00 → effective
      // blocker 16:30–17:00, last bookable slot ends at 16:30.
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 30,
        slotIntervalMinutes: 30,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [{
          staffId: "staff-alice",
          startTime: new Date("2026-05-18T16:30:00Z"),
          endTime: new Date("2026-05-18T17:30:00Z"),
        }],
        breaks: [],
      });
      const starts = result.map((s) => s.start);
      expect(starts).not.toContain("2026-05-18T16:30:00.000Z");
      expect(starts[starts.length - 1]).toBe("2026-05-18T16:00:00.000Z");
    });

    it("ignores a booking entirely outside the open window", () => {
      // Booking 19:00–20:00 with business close 17:00 — should not affect output
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 60,
        slotIntervalMinutes: 60,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [{
          staffId: "staff-alice",
          startTime: new Date("2026-05-18T19:00:00Z"),
          endTime: new Date("2026-05-18T20:00:00Z"),
        }],
        breaks: [],
      });
      expect(result).toHaveLength(8); // full day
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // Boundary alignment: blockers exactly on the open or close minute.
  // ─────────────────────────────────────────────────────────────────────
  describe("blocker on exact boundary", () => {
    it("blocker that starts exactly at open consumes the morning", () => {
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 60,
        slotIntervalMinutes: 60,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [{
          staffId: "staff-alice",
          startTime: new Date("2026-05-18T09:00:00Z"),
          endTime: new Date("2026-05-18T10:00:00Z"),
        }],
        breaks: [],
      });
      const starts = result.map((s) => s.start);
      expect(starts).not.toContain("2026-05-18T09:00:00.000Z");
      expect(starts[0]).toBe("2026-05-18T10:00:00.000Z");
      expect(result).toHaveLength(7);
    });

    it("blocker that ends exactly at close consumes the evening", () => {
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 60,
        slotIntervalMinutes: 60,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [{
          staffId: "staff-alice",
          startTime: new Date("2026-05-18T16:00:00Z"),
          endTime: new Date("2026-05-18T17:00:00Z"),
        }],
        breaks: [],
      });
      const starts = result.map((s) => s.start);
      expect(starts).not.toContain("2026-05-18T16:00:00.000Z");
      expect(starts[starts.length - 1]).toBe("2026-05-18T15:00:00.000Z");
      expect(result).toHaveLength(7);
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // Half-open boundaries: a candidate exactly at a booking's end is free; a
  // candidate exactly at a booking's start is blocked. Non-grid-aligned
  // bookings block the grid cells whose start falls inside them.
  // ─────────────────────────────────────────────────────────────────────
  describe("booking boundary handling", () => {
    it("offers only the cell that fully fits between two bookings", () => {
      // 09:30-10:00 and 10:30-11:00 leave a 30-min gap [10:00, 10:30). A 30-min
      // service fits only at 10:00 (10:00+30 = 10:30, exact). 10:15 would run to
      // 10:45 — past the 10:30 booking — so it is not offered.
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 30,
        slotIntervalMinutes: 15,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [
          { staffId: "staff-alice", startTime: new Date("2026-05-18T09:30:00Z"), endTime: new Date("2026-05-18T10:00:00Z") },
          { staffId: "staff-alice", startTime: new Date("2026-05-18T10:30:00Z"), endTime: new Date("2026-05-18T11:00:00Z") },
        ],
        breaks: [],
      });
      const inGap = result.map((s) => s.start).filter(
        (s) => s >= "2026-05-18T10:00:00.000Z" && s < "2026-05-18T10:30:00.000Z",
      );
      expect(inGap).toEqual(["2026-05-18T10:00:00.000Z"]);
    });

    it("a booking not aligned to the grid blocks every cell whose span overlaps it", () => {
      // Booking 10:07–10:37. A 15-min service overlaps it from 10:00 (→10:15,
      // crosses 10:07) through 10:30 (→10:45, crosses 10:37). 09:45 ends at
      // 10:00 (clear) and 10:45 starts after 10:37 (clear).
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 15,
        slotIntervalMinutes: 15,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [
          { staffId: "staff-alice", startTime: new Date("2026-05-18T10:07:00Z"), endTime: new Date("2026-05-18T10:37:00Z") },
        ],
        breaks: [],
      });
      const starts = result.map((s) => s.start);
      expect(starts).toContain("2026-05-18T09:45:00.000Z"); // ends 10:00, before booking
      expect(starts).not.toContain("2026-05-18T10:00:00.000Z"); // 10:00–10:15 crosses 10:07
      expect(starts).not.toContain("2026-05-18T10:15:00.000Z"); // inside booking
      expect(starts).not.toContain("2026-05-18T10:30:00.000Z"); // 10:30–10:45 crosses 10:37
      expect(starts).toContain("2026-05-18T10:45:00.000Z"); // starts after booking end (10:37)
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // Multi-blocker merging: three or more blockers, including one fully
  // contained inside another.
  // ─────────────────────────────────────────────────────────────────────
  describe("multi-blocker merging", () => {
    it("merges three chained overlapping blockers", () => {
      // 10:00-10:30, 10:20-11:00, 10:45-11:30 → single blocker 10:00-11:30
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 30,
        slotIntervalMinutes: 30,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [
          {
            staffId: "staff-alice",
            startTime: new Date("2026-05-18T10:00:00Z"),
            endTime: new Date("2026-05-18T10:30:00Z"),
          },
          {
            staffId: "staff-alice",
            startTime: new Date("2026-05-18T10:20:00Z"),
            endTime: new Date("2026-05-18T11:00:00Z"),
          },
          {
            staffId: "staff-alice",
            startTime: new Date("2026-05-18T10:45:00Z"),
            endTime: new Date("2026-05-18T11:30:00Z"),
          },
        ],
        breaks: [],
      });
      const starts = result.map((s) => s.start);
      // Nothing inside the merged blocker
      expect(starts).not.toContain("2026-05-18T10:00:00.000Z");
      expect(starts).not.toContain("2026-05-18T10:30:00.000Z");
      expect(starts).not.toContain("2026-05-18T11:00:00.000Z");
      // First slot after the merged blocker
      expect(starts).toContain("2026-05-18T11:30:00.000Z");
    });

    it("handles a blocker fully contained within another blocker", () => {
      // Outer 10:00-12:00, inner 10:30-11:30 → effective 10:00-12:00
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 60,
        slotIntervalMinutes: 60,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [
          {
            staffId: "staff-alice",
            startTime: new Date("2026-05-18T10:00:00Z"),
            endTime: new Date("2026-05-18T12:00:00Z"),
          },
          {
            staffId: "staff-alice",
            startTime: new Date("2026-05-18T10:30:00Z"),
            endTime: new Date("2026-05-18T11:30:00Z"),
          },
        ],
        breaks: [],
      });
      const starts = result.map((s) => s.start);
      expect(starts).not.toContain("2026-05-18T10:00:00.000Z");
      expect(starts).not.toContain("2026-05-18T11:00:00.000Z");
      expect(starts).toContain("2026-05-18T09:00:00.000Z");
      expect(starts).toContain("2026-05-18T12:00:00.000Z");
      // 9:00 + 12:00..16:00 = 6 slots total
      expect(result).toHaveLength(6);
    });

    it("merges a break and an adjacent booking into a single blocker", () => {
      // Break 12:00-13:00 + booking 13:00-14:00 → blocker 12:00-14:00
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 60,
        slotIntervalMinutes: 60,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [{
          staffId: "staff-alice",
          startTime: new Date("2026-05-18T13:00:00Z"),
          endTime: new Date("2026-05-18T14:00:00Z"),
        }],
        breaks: [{ startTime: "12:00", endTime: "13:00" }],
      });
      const starts = result.map((s) => s.start);
      expect(starts).not.toContain("2026-05-18T12:00:00.000Z");
      expect(starts).not.toContain("2026-05-18T13:00:00.000Z");
      expect(starts).toContain("2026-05-18T11:00:00.000Z");
      expect(starts).toContain("2026-05-18T14:00:00.000Z");
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // Granularity > service duration: rare but legal. Slots step by the
  // larger value, not the service duration. Useful for businesses that
  // only offer one long service alongside a 15-min one.
  // ─────────────────────────────────────────────────────────────────────
  it("respects granularity larger than service duration", () => {
    // G=60, service=15 → slots step by 60 (one per hour), each lasting 15 min
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 15,
      slotIntervalMinutes: 60,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE],
      staffOverrides: [],
      existingBookings: [],
      breaks: [],
    });
    const starts = result.map((s) => s.start);
    expect(starts).toEqual([
      "2026-05-18T09:00:00.000Z",
      "2026-05-18T10:00:00.000Z",
      "2026-05-18T11:00:00.000Z",
      "2026-05-18T12:00:00.000Z",
      "2026-05-18T13:00:00.000Z",
      "2026-05-18T14:00:00.000Z",
      "2026-05-18T15:00:00.000Z",
      "2026-05-18T16:00:00.000Z",
    ]);
  });

  it("does not let one staff's booking block another staff's slot", () => {
    const result = generateSlots({
      date: "2026-05-18",
      serviceDurationMinutes: 30,
      slotIntervalMinutes: 15,
      businessHours: BUSINESS_HOURS,
      staff: [ALICE, BOB],
      staffOverrides: [],
      existingBookings: [{
        staffId: "staff-alice",
        startTime: new Date("2026-05-18T10:00:00Z"),
        endTime: new Date("2026-05-18T10:30:00Z"),
      }],
      breaks: [],
    });
    const bobStarts = result.filter((s) => s.staffId === "staff-bob").map((s) => s.start);
    // Bob's 10:00 slot remains available because the booking was Alice's only
    expect(bobStarts).toContain("2026-05-18T10:00:00.000Z");
  });

  // ─────────────────────────────────────────────────────────────────────
  // Product rule (reversed by the owner on 2026-06-07): a candidate is bookable
  // only if its FULL duration fits in the gap. A service may never overflow into
  // a later booking — "can I fit X minutes here?" decides each cell.
  // ─────────────────────────────────────────────────────────────────────
  describe("a service must fully fit before the next booking (no overflow)", () => {
    function startsFor(bookingStart: string, bookingEnd: string, serviceDurationMinutes = 15): string[] {
      return generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes,
        slotIntervalMinutes: 15,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [
          { staffId: "staff-alice", startTime: new Date(bookingStart), endTime: new Date(bookingEnd) },
        ],
        breaks: [],
      }).map((s) => s.start);
    }

    it("a 15-min service with a 10:00–10:15 booking blocks only 10:00", () => {
      // Service == grid cell here, so fit-check coincides with cell coverage.
      const starts = startsFor("2026-05-18T10:00:00Z", "2026-05-18T10:15:00Z");
      expect(starts).toContain("2026-05-18T09:45:00.000Z"); // ends exactly at 10:00
      expect(starts).not.toContain("2026-05-18T10:00:00.000Z");
      expect(starts).toContain("2026-05-18T10:15:00.000Z");
    });

    it("a 15-min service with a 10:00–10:30 booking blocks 10:00 and 10:15", () => {
      const starts = startsFor("2026-05-18T10:00:00Z", "2026-05-18T10:30:00Z");
      expect(starts).toContain("2026-05-18T09:45:00.000Z"); // ends at 10:00, fits
      expect(starts).not.toContain("2026-05-18T10:00:00.000Z");
      expect(starts).not.toContain("2026-05-18T10:15:00.000Z");
      expect(starts).toContain("2026-05-18T10:30:00.000Z");
    });

    it("a 45-min service with a 10:00–10:45 booking blocks the whole lead-up", () => {
      // The reversed rule: a 45-min start at 09:30 would run to 10:15, into the
      // 10:00 booking — so it is blocked, along with 09:45. 09:15 (→10:00) still
      // fits exactly, and the slot reopens at the booking's end (10:45).
      const starts = startsFor("2026-05-18T10:00:00Z", "2026-05-18T10:45:00Z", 45);
      expect(starts).toContain("2026-05-18T09:15:00.000Z"); // 09:15+45 = 10:00, exact fit
      expect(starts).not.toContain("2026-05-18T09:30:00.000Z"); // would overflow into 10:00
      expect(starts).not.toContain("2026-05-18T09:45:00.000Z");
      expect(starts).not.toContain("2026-05-18T10:00:00.000Z");
      expect(starts).not.toContain("2026-05-18T10:15:00.000Z");
      expect(starts).not.toContain("2026-05-18T10:30:00.000Z");
      expect(starts).toContain("2026-05-18T10:45:00.000Z"); // reopens at booking end
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // The owner's worked example (2026-06-07). Day opens 10:00 on a 15-min grid
  // (shortest service). A 45-min booking sits at 10:30–11:15, leaving a 30-min
  // gap before it. "Can I fit X minutes in this gap?" decides each cell.
  // ─────────────────────────────────────────────────────────────────────
  describe("owner example: 30-min gap before a 10:30 booking", () => {
    const OPEN_AT_TEN: BusinessHours[] = [
      { dayOfWeek: 1, openTime: "10:00", closeTime: "18:00" },
    ];
    const BOOKING: ExistingBooking = {
      staffId: "staff-alice",
      startTime: new Date("2026-05-18T10:30:00Z"),
      endTime: new Date("2026-05-18T11:15:00Z"), // 45-min "Service C"
    };

    function offeredStarts(serviceDurationMinutes: number): string[] {
      return generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes,
        slotIntervalMinutes: 15,
        businessHours: OPEN_AT_TEN,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [BOOKING],
        breaks: [],
      }).map((s) => s.start);
    }

    const TEN = "2026-05-18T10:00:00.000Z";
    const TEN_FIFTEEN = "2026-05-18T10:15:00.000Z";

    it("Service A (15 min): both 10:00 and 10:15 are bookable", () => {
      const starts = offeredStarts(15);
      expect(starts).toContain(TEN);          // 10:00+15 = 10:15
      expect(starts).toContain(TEN_FIFTEEN);  // 10:15+15 = 10:30, touches the booking
    });

    it("30-min service: 10:00 is bookable, 10:15 is not", () => {
      const starts = offeredStarts(30);
      expect(starts).toContain(TEN);              // 10:00+30 = 10:30, exact fit
      expect(starts).not.toContain(TEN_FIFTEEN);  // 10:15+30 = 10:45, into the booking
    });

    it("Service C (45 min): neither 10:00 nor 10:15 is bookable", () => {
      const starts = offeredStarts(45);
      expect(starts).not.toContain(TEN);          // 10:00+45 = 10:45
      expect(starts).not.toContain(TEN_FIFTEEN);  // 10:15+45 = 11:00
    });

    it("Service D (60 min): neither 10:00 nor 10:15 is bookable", () => {
      const starts = offeredStarts(60);
      expect(starts).not.toContain(TEN);
      expect(starts).not.toContain(TEN_FIFTEEN);
    });

    it("reopens at the booking's end (11:15) for every service that fits before close", () => {
      expect(offeredStarts(15)).toContain("2026-05-18T11:15:00.000Z");
      expect(offeredStarts(45)).toContain("2026-05-18T11:15:00.000Z");
      expect(offeredStarts(60)).toContain("2026-05-18T11:15:00.000Z");
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // The owner confirmed the fit-check applies to every gap edge, not just
  // bookings: a service may not overflow into a break or past closing time.
  // ─────────────────────────────────────────────────────────────────────
  describe("fit-check also guards breaks and closing time", () => {
    it("a service may not overflow into a break", () => {
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 45,
        slotIntervalMinutes: 15,
        businessHours: BUSINESS_HOURS, // 09:00–17:00
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [],
        breaks: [{ startTime: "12:00", endTime: "13:00" }],
      });
      const starts = result.map((s) => s.start);
      expect(starts).toContain("2026-05-18T11:15:00.000Z"); // 11:15+45 = 12:00, exact fit
      expect(starts).not.toContain("2026-05-18T11:30:00.000Z"); // would run to 12:15, into the break
      expect(starts).not.toContain("2026-05-18T11:45:00.000Z");
      expect(starts).toContain("2026-05-18T13:00:00.000Z"); // reopens after the break
    });

    it("a service may not overflow past closing time", () => {
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 45,
        slotIntervalMinutes: 15,
        businessHours: BUSINESS_HOURS, // closes 17:00
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [],
        breaks: [],
      });
      const starts = result.map((s) => s.start);
      expect(starts).toContain("2026-05-18T16:15:00.000Z"); // 16:15+45 = 17:00, exact fit
      expect(starts.some((s) => s > "2026-05-18T16:15:00.000Z")).toBe(false); // nothing runs past close
    });
  });
});
