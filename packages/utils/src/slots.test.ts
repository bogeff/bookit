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

  // A booking blocks only the grid cells whose START falls inside it; the
  // candidate service's duration is NOT projected backwards. A 09:30–10:00
  // booking blocks 09:30 and 09:45, but the earlier 09:00 slot stays bookable
  // even though a 60-min service there would overflow into the booking.
  it("blocks only the grid cells whose start falls inside a booking", () => {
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
    expect(starts).toContain("2026-05-18T09:00:00.000Z"); // overflow into booking allowed
    expect(starts).not.toContain("2026-05-18T09:30:00.000Z");
    expect(starts).not.toContain("2026-05-18T09:45:00.000Z");
    expect(starts).toContain("2026-05-18T10:00:00.000Z");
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
  // The gap between two bookings fills with every free grid position. Under
  // the "block only the start cell" rule the candidate's duration no longer
  // shrinks the gap from the right — a longer service is simply allowed to
  // overflow past the next booking.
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

    const ALL_THREE = [
      "2026-05-18T10:15:00.000Z",
      "2026-05-18T10:30:00.000Z",
      "2026-05-18T10:45:00.000Z",
    ];

    it("offers every free grid start in the gap for a 15-min service", () => {
      expect(startsInGap(15)).toEqual(ALL_THREE);
    });

    it("offers the same starts for a 30-min service (overflow allowed)", () => {
      expect(startsInGap(30)).toEqual(ALL_THREE);
    });

    it("offers the same starts for a 45-min service that overruns the next booking", () => {
      expect(startsInGap(45)).toEqual(ALL_THREE);
    });

    it("10:15 (the cell at the first booking's end) is never blocked", () => {
      expect(startsInGap(60)).toContain("2026-05-18T10:15:00.000Z");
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
    it("offers both free cells between two bookings (booking end is exclusive)", () => {
      // 09:30-10:00 and 10:30-11:00 leave the 10:00 and 10:15 cells free.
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
      // Both free cells are offered; the 30-min service at 10:15 overflows into
      // the 10:30 booking, which is allowed.
      expect(inGap).toEqual(["2026-05-18T10:00:00.000Z", "2026-05-18T10:15:00.000Z"]);
    });

    it("a booking not aligned to the grid blocks the cells whose start falls inside it", () => {
      // Booking 10:07–10:37 covers the 10:15 and 10:30 grid cells.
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
      expect(starts).toContain("2026-05-18T10:00:00.000Z"); // before the booking start
      expect(starts).not.toContain("2026-05-18T10:15:00.000Z"); // inside booking
      expect(starts).not.toContain("2026-05-18T10:30:00.000Z"); // inside booking
      expect(starts).toContain("2026-05-18T10:45:00.000Z"); // after booking end (10:37)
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
  // Product rule (clarified by the owner): a candidate start is unavailable
  // ONLY if it falls inside an existing booking. A service's duration is not
  // projected backwards, and overflow into a later booking is allowed.
  // ─────────────────────────────────────────────────────────────────────
  describe("only the cells a booking covers are blocked", () => {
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

    it("a 10:00 booking one grid-cell long blocks only 10:00", () => {
      const starts = startsFor("2026-05-18T10:00:00Z", "2026-05-18T10:15:00Z");
      expect(starts).toContain("2026-05-18T09:45:00.000Z");
      expect(starts).not.toContain("2026-05-18T10:00:00.000Z");
      expect(starts).toContain("2026-05-18T10:15:00.000Z");
    });

    it("a 10:00 booking of 30 min blocks 10:00 and 10:15 only", () => {
      const starts = startsFor("2026-05-18T10:00:00Z", "2026-05-18T10:30:00Z");
      expect(starts).not.toContain("2026-05-18T10:00:00.000Z");
      expect(starts).not.toContain("2026-05-18T10:15:00.000Z");
      expect(starts).toContain("2026-05-18T10:30:00.000Z");
      expect(starts).toContain("2026-05-18T09:45:00.000Z"); // no backward blocking
    });

    it("a 45-min service with a 10:00–10:45 booking keeps 09:30 and 09:45 bookable", () => {
      // The original bug report: a 45-min candidate at 09:30 overflows into the
      // 10:00 booking, but overflow is allowed — the lead-up stays available.
      const starts = startsFor("2026-05-18T10:00:00Z", "2026-05-18T10:45:00Z", 45);
      expect(starts).toContain("2026-05-18T09:30:00.000Z");
      expect(starts).toContain("2026-05-18T09:45:00.000Z");
      // Only the cells the booking actually covers are blocked:
      expect(starts).not.toContain("2026-05-18T10:00:00.000Z");
      expect(starts).not.toContain("2026-05-18T10:15:00.000Z");
      expect(starts).not.toContain("2026-05-18T10:30:00.000Z");
      // And it reopens at the booking's end:
      expect(starts).toContain("2026-05-18T10:45:00.000Z");
    });
  });
});
