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

  // Regression: partial overlap with an existing booking (e.g. a 30-min
  // booking from 09:30–10:00 blocks the 09:00–10:00 slot).
  it("blocks a slot when an existing booking partially overlaps it", () => {
    const booking: ExistingBooking = {
      staffId: "staff-alice",
      startTime: new Date("2026-05-18T09:30:00Z"),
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
    const starts = result.map((s) => s.start);
    expect(starts.some((s) => s.includes("T09:00"))).toBe(false);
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
  // Gap-fill: candidate starts anchor to free-interval start, not a
  // global grid aligned to business open time. Granularity is the
  // shortest service the business offers (15 min in this scenario:
  // services of 15/30/45/60 min). The two bookings carve a 45-min gap
  // from 10:15 to 11:00.
  // ─────────────────────────────────────────────────────────────────────
  describe("gap-fill across a 10:15→11:00 free interval", () => {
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

    it("15-min service fills the gap with three slots (10:15, 10:30, 10:45)", () => {
      expect(startsInGap(15)).toEqual([
        "2026-05-18T10:15:00.000Z",
        "2026-05-18T10:30:00.000Z",
        "2026-05-18T10:45:00.000Z",
      ]);
    });

    it("30-min service offers 10:15 and 10:30 as starting positions", () => {
      expect(startsInGap(30)).toEqual([
        "2026-05-18T10:15:00.000Z",
        "2026-05-18T10:30:00.000Z",
      ]);
    });

    it("45-min service offers exactly one slot at 10:15", () => {
      expect(startsInGap(45)).toEqual(["2026-05-18T10:15:00.000Z"]);
    });

    it("60-min service finds no fit in the 45-min gap", () => {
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
  // Tight-fit free intervals: at exactly the service duration, one slot.
  // One minute short: zero slots.
  // ─────────────────────────────────────────────────────────────────────
  describe("tight-fit free intervals", () => {
    it("emits exactly one slot when the free interval equals service duration", () => {
      // Bookings carve a 30-min gap (10:00-10:30 ends, 11:00-… begins)
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 30,
        slotIntervalMinutes: 15,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [
          {
            staffId: "staff-alice",
            startTime: new Date("2026-05-18T09:30:00Z"),
            endTime: new Date("2026-05-18T10:00:00Z"),
          },
          {
            staffId: "staff-alice",
            startTime: new Date("2026-05-18T10:30:00Z"),
            endTime: new Date("2026-05-18T11:00:00Z"),
          },
        ],
        breaks: [],
      });
      const inGap = result.map((s) => s.start).filter(
        (s) => s >= "2026-05-18T10:00:00.000Z" && s < "2026-05-18T10:30:00.000Z",
      );
      expect(inGap).toEqual(["2026-05-18T10:00:00.000Z"]);
    });

    it("emits zero slots when the free interval is one minute short", () => {
      // 29-minute gap, 30-min service → no slot
      const result = generateSlots({
        date: "2026-05-18",
        serviceDurationMinutes: 30,
        slotIntervalMinutes: 1,
        businessHours: BUSINESS_HOURS,
        staff: [ALICE],
        staffOverrides: [],
        existingBookings: [
          {
            staffId: "staff-alice",
            startTime: new Date("2026-05-18T09:30:00Z"),
            endTime: new Date("2026-05-18T10:00:00Z"),
          },
          {
            staffId: "staff-alice",
            startTime: new Date("2026-05-18T10:29:00Z"),
            endTime: new Date("2026-05-18T11:00:00Z"),
          },
        ],
        breaks: [],
      });
      const inGap = result.map((s) => s.start).filter(
        (s) => s >= "2026-05-18T10:00:00.000Z" && s < "2026-05-18T10:29:00.000Z",
      );
      expect(inGap).toEqual([]);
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
});
