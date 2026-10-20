import { describe, it, expect } from "vitest";
import { customerNameSchema, customerPhoneSchema, slotConflictWhere, ACTIVE_BOOKING_STATUSES, checkBookable } from "./booking-validation";

// ── customerNameSchema ────────────────────────────────────────────────────────

describe("customerNameSchema", () => {
  // ── Valid names ─────────────────────────────────────────────────────────────

  it("accepts a plain Latin name", () => {
    expect(customerNameSchema.safeParse("Ana Petrovska").success).toBe(true);
  });

  it("accepts a Cyrillic name (Macedonian)", () => {
    expect(customerNameSchema.safeParse("Ана Петровска").success).toBe(true);
  });

  it("accepts a single-word name", () => {
    expect(customerNameSchema.safeParse("Ana").success).toBe(true);
  });

  it("accepts a name with multiple spaces", () => {
    expect(customerNameSchema.safeParse("Ana Maria Petrovska").success).toBe(true);
  });

  it("accepts exactly 30 characters", () => {
    const name = "A".repeat(30);
    expect(customerNameSchema.safeParse(name).success).toBe(true);
  });

  it("accepts names with accented Latin letters (e.g. Albanian)", () => {
    expect(customerNameSchema.safeParse("Ëngjëll Krasniqi").success).toBe(true);
  });

  // ── Invalid names ──────────────────────────────────────────────────────────

  it("rejects an empty string", () => {
    expect(customerNameSchema.safeParse("").success).toBe(false);
  });

  it("rejects a name longer than 30 characters", () => {
    expect(customerNameSchema.safeParse("A".repeat(31)).success).toBe(false);
  });

  it("rejects a name containing digits", () => {
    expect(customerNameSchema.safeParse("Ana2 Petrovska").success).toBe(false);
  });

  it("rejects a name containing special characters", () => {
    expect(customerNameSchema.safeParse("Ana-Petrovska").success).toBe(false);
    expect(customerNameSchema.safeParse("Ana.Petrovska").success).toBe(false);
    expect(customerNameSchema.safeParse("Ana@Petrovska").success).toBe(false);
  });

  it("rejects a name that is only whitespace", () => {
    expect(customerNameSchema.safeParse("   ").success).toBe(false);
  });

  it("rejects a name with punctuation", () => {
    expect(customerNameSchema.safeParse("Ana! Petrovska").success).toBe(false);
  });

  it("rejects null and undefined (type guard)", () => {
    expect(customerNameSchema.safeParse(null).success).toBe(false);
    expect(customerNameSchema.safeParse(undefined).success).toBe(false);
  });
});

// ── customerPhoneSchema ───────────────────────────────────────────────────────

describe("customerPhoneSchema", () => {
  // ── Valid phones ────────────────────────────────────────────────────────────

  it("accepts a valid 9-digit phone starting with 07", () => {
    expect(customerPhoneSchema.safeParse("071234567").success).toBe(true);
    expect(customerPhoneSchema.safeParse("075555555").success).toBe(true);
    expect(customerPhoneSchema.safeParse("078000001").success).toBe(true);
  });

  it("accepts every valid 07X prefix", () => {
    for (const x of "0123456789") {
      const phone = `07${x}${x}${x}${x}${x}${x}${x}`;
      expect(customerPhoneSchema.safeParse(phone).success).toBe(true);
    }
  });

  // ── Invalid phones ──────────────────────────────────────────────────────────

  it("rejects a phone starting with 06", () => {
    expect(customerPhoneSchema.safeParse("061234567").success).toBe(false);
  });

  it("rejects a phone starting with 08", () => {
    expect(customerPhoneSchema.safeParse("081234567").success).toBe(false);
  });

  it("rejects a phone with only 8 digits", () => {
    expect(customerPhoneSchema.safeParse("07123456").success).toBe(false);
  });

  it("rejects a phone with 10 digits", () => {
    expect(customerPhoneSchema.safeParse("0712345678").success).toBe(false);
  });

  it("rejects a phone with a leading +389 prefix", () => {
    expect(customerPhoneSchema.safeParse("+38971234567").success).toBe(false);
  });

  it("rejects a phone containing non-digit characters", () => {
    expect(customerPhoneSchema.safeParse("07 123 456").success).toBe(false);
    expect(customerPhoneSchema.safeParse("07-1234567").success).toBe(false);
  });

  it("rejects an empty string", () => {
    expect(customerPhoneSchema.safeParse("").success).toBe(false);
  });

  it("rejects null and undefined", () => {
    expect(customerPhoneSchema.safeParse(null).success).toBe(false);
    expect(customerPhoneSchema.safeParse(undefined).success).toBe(false);
  });
});

// ── slotConflictWhere ─────────────────────────────────────────────────────────

describe("slotConflictWhere", () => {
  const START = new Date("2026-06-07T10:00:00Z");
  const END = new Date("2026-06-07T10:45:00Z");

  it("scopes the query to the given staff member", () => {
    expect(slotConflictWhere("staff-1", START, END).staffId).toBe("staff-1");
  });

  it("only considers pending and confirmed bookings as occupying a slot", () => {
    expect(slotConflictWhere("staff-1", START, END).status).toEqual({
      in: ["pending", "confirmed"],
    });
    // cancelled/completed must never block a new booking
    expect(ACTIVE_BOOKING_STATUSES).not.toContain("cancelled");
    expect(ACTIVE_BOOKING_STATUSES).not.toContain("completed");
  });

  it("builds a half-open overlap test: existing.start < newEnd AND existing.end > newStart", () => {
    const where = slotConflictWhere("staff-1", START, END);
    expect(where.startTime).toEqual({ lt: END });
    expect(where.endTime).toEqual({ gt: START });
  });

  it("treats back-to-back bookings as non-conflicting (strict bounds)", () => {
    // The bounds are strict (lt/gt), so an existing booking ending exactly at
    // START or starting exactly at END falls outside the match window.
    const where = slotConflictWhere("staff-1", START, END);
    // A booking [09:00, 10:00) ends at START → endTime { gt: START } excludes it.
    expect((where.endTime as { gt: Date }).gt).toEqual(START);
    // A booking [10:45, 11:30) starts at END → startTime { lt: END } excludes it.
    expect((where.startTime as { lt: Date }).lt).toEqual(END);
  });

  it("omits an id filter when no booking is excluded (new bookings)", () => {
    expect(slotConflictWhere("staff-1", START, END)).not.toHaveProperty("id");
  });

  it("excludes a specific booking from the search (rescheduling its own slot)", () => {
    // A reschedule must not count the booking being moved as conflicting with
    // its own old slot.
    const where = slotConflictWhere("staff-1", START, END, "booking-42");
    expect(where).toHaveProperty("id", { not: "booking-42" });
  });
});

describe("checkBookable", () => {
  const approved = { status: "approved", isOnlineBookingEnabled: true };

  it("allows an approved business with online booking on", () => {
    expect(checkBookable(approved)).toBeNull();
  });

  it("reports NOT_FOUND for a missing business", () => {
    expect(checkBookable(null)).toBe("NOT_FOUND");
  });

  it.each(["pending", "rejected", "suspended"])("reports NOT_FOUND for status %s", (status) => {
    expect(checkBookable({ status, isOnlineBookingEnabled: true })).toBe("NOT_FOUND");
  });

  // DISC-11: the flag used to only hide the business from the homepage listing.
  it("reports ONLINE_BOOKING_DISABLED when the business switched reservations off", () => {
    expect(checkBookable({ status: "approved", isOnlineBookingEnabled: false })).toBe(
      "ONLINE_BOOKING_DISABLED"
    );
  });

  // Approval is Calendra's decision, the switch is the business's own. An
  // unapproved business is not found whichever way its switch is set — we do
  // not leak that it exists.
  it("prefers NOT_FOUND over ONLINE_BOOKING_DISABLED for an unapproved business", () => {
    expect(checkBookable({ status: "pending", isOnlineBookingEnabled: false })).toBe("NOT_FOUND");
  });
});
