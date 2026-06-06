import { describe, it, expect } from "vitest";
import { customerNameSchema, customerPhoneSchema } from "./booking-validation";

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
