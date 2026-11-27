import { describe, it, expect } from "vitest";
import { customerNameSchema, customerPhoneSchema, customerPhoneStoredSchema, slotConflictWhere, ACTIVE_BOOKING_STATUSES, checkBookable, checkBookingWindow } from "./booking-validation";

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

describe("checkBookingWindow", () => {
  const now = new Date("2026-05-18T12:00:00.000Z");
  const at = (iso: string) => new Date(iso);

  it("allows a time later today", () => {
    expect(checkBookingWindow(at("2026-05-18T15:00:00.000Z"), 90, now)).toBeNull();
  });

  it("allows a time well inside the horizon", () => {
    expect(checkBookingWindow(at("2026-06-18T10:00:00.000Z"), 90, now)).toBeNull();
  });

  // IMP-05: nothing used to stop a booking in the past.
  it("rejects a time that has already passed", () => {
    expect(checkBookingWindow(at("2026-05-18T11:59:00.000Z"), 90, now)).toBe("IN_THE_PAST");
  });

  it("rejects a time last year", () => {
    expect(checkBookingWindow(at("2025-05-18T10:00:00.000Z"), 90, now)).toBe("IN_THE_PAST");
  });

  it("treats exactly now as past — the slot is already starting", () => {
    expect(checkBookingWindow(now, 90, now)).toBe("IN_THE_PAST");
  });

  // IMP-04: MAX_ADVANCE_BOOKING_DAYS was declared and enforced nowhere.
  it("rejects a time beyond the horizon", () => {
    expect(checkBookingWindow(at("2029-05-18T10:00:00.000Z"), 90, now)).toBe("TOO_FAR_AHEAD");
  });

  // The horizon is the end of the 90th day, so the whole of that day is
  // bookable rather than being cut off at the current time of day.
  it("allows the last moment of the final day", () => {
    expect(checkBookingWindow(at("2026-08-16T23:59:00.000Z"), 90, now)).toBeNull();
  });

  it("rejects the first moment of the day after", () => {
    expect(checkBookingWindow(at("2026-08-17T00:00:00.000Z"), 90, now)).toBe("TOO_FAR_AHEAD");
  });

  it("honours a tighter horizon", () => {
    expect(checkBookingWindow(at("2026-05-25T10:00:00.000Z"), 3, now)).toBe("TOO_FAR_AHEAD");
    expect(checkBookingWindow(at("2026-05-20T10:00:00.000Z"), 3, now)).toBeNull();
  });

  it("allows only today when the horizon is 0", () => {
    expect(checkBookingWindow(at("2026-05-18T23:00:00.000Z"), 0, now)).toBeNull();
    expect(checkBookingWindow(at("2026-05-19T01:00:00.000Z"), 0, now)).toBe("TOO_FAR_AHEAD");
  });
});

// ── customerPhoneStoredSchema ────────────────────────────────────────────────
//
// The parse result is what gets stored, so every assertion here is about the
// *output*, not merely about acceptance. → FIX-33

describe("customerPhoneStoredSchema", () => {
  const parse = (raw: string) => customerPhoneStoredSchema.safeParse(raw);
  const out = (raw: string) => {
    const r = parse(raw);
    if (!r.success) throw new Error(`expected ${raw} to parse`);
    return r.data;
  };

  // ── Canonicalisation ──────────────────────────────────────────────────────

  it("normalises the local 07 form the UI collects", () => {
    expect(out("070123456")).toBe("+38970123456");
  });

  it("passes an already-canonical E.164 number through unchanged", () => {
    expect(out("+38970123456")).toBe("+38970123456");
  });

  // `normalizePhone()` tests `startsWith("0")` before it considers an
  // international prefix, so "00389…" loses exactly one zero and becomes
  // "+389038970123456". The refine rejects that rather than storing it — which
  // is the safe outcome, but note the util's own doc comment claims to accept
  // "007XXXXXXXX", and that branch is equally broken. Unreachable until now,
  // because the only validating caller was the mobile-only public schema.
  // → FIX-34
  it("rejects the 00389 international prefix rather than mangling it", () => {
    expect(parse("0038970123456").success).toBe(false);
  });

  it("normalises a bare 389 country code", () => {
    expect(out("38970123456")).toBe("+38970123456");
  });

  it("normalises a bare local number with no trunk zero", () => {
    expect(out("70123456")).toBe("+38970123456");
  });

  it("strips spaces, dashes and parentheses", () => {
    expect(out("070 123 456")).toBe("+38970123456");
    expect(out("070-123-456")).toBe("+38970123456");
    expect(out("+389 (70) 123-456")).toBe("+38970123456");
  });

  // This is the bug in one assertion: five spellings one customer might give
  // across five bookings used to be stored as five different values, so
  // grouping bookings by phone could not find them. → FEAT-36
  it("collapses every accepted spelling of one number onto a single value", () => {
    const spellings = ["070123456", "+38970123456", "38970123456", "070 123 456", "+389 (70) 123-456"];
    const stored = new Set(spellings.map(out));
    expect(stored).toEqual(new Set(["+38970123456"]));
    expect(stored.size).toBe(1);
  });

  // The repair pass re-runs this over existing rows, so a second application
  // must be a no-op or the migration is not safely re-runnable. → FEAT-35
  it("is idempotent — parsing its own output returns the same value", () => {
    const once = out("070123456");
    expect(out(once)).toBe(once);
  });

  it("accepts a landline, which staff-side paths must not reject", () => {
    // Nothing texts a manually added booking unless staff ask it to, so a
    // walk-in leaving a Skopje landline is legitimate here even though the
    // public OTP path is mobile-only.
    expect(out("023109100")).toBe("+38923109100");
  });

  // ── Rejection ─────────────────────────────────────────────────────────────
  //
  // normalizePhone()'s last branch prepends +389 to whatever digits it is
  // given, so each of these would otherwise be *stored* as a plausible-looking
  // Macedonian number. The refine on the result is what rejects them.

  it("rejects a foreign number instead of relabelling it as Macedonian", () => {
    const r = parse("+447123456789");
    expect(r.success).toBe(false);
  });

  it("rejects a number with too few digits", () => {
    expect(parse("0701").success).toBe(false);
  });

  it("rejects a number with too many digits", () => {
    expect(parse("07012345678901").success).toBe(false);
  });

  it("rejects free text", () => {
    expect(parse("hello").success).toBe(false);
    expect(parse("ask reception").success).toBe(false);
  });

  it("rejects an empty string", () => {
    expect(parse("").success).toBe(false);
  });

  it("rejects punctuation with no digits", () => {
    expect(parse("---").success).toBe(false);
  });

  // ── Relationship to the public schema ─────────────────────────────────────

  it("is wider than the mobile-only public schema, by design", () => {
    // The public booking paths keep customerPhoneSchema because an OTP has to
    // arrive at the number. A landline fails there and succeeds here.
    expect(customerPhoneSchema.safeParse("023109100").success).toBe(false);
    expect(customerPhoneStoredSchema.safeParse("023109100").success).toBe(true);
  });
});
