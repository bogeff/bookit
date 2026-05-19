import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { slugify, generateBusinessSlug } from "./slug";

describe("slugify", () => {
  it("lowercases the input", () => {
    expect(slugify("Salon Marta")).toBe("salon-marta");
  });

  it("collapses runs of whitespace into a single dash", () => {
    expect(slugify("Salon   Marta")).toBe("salon-marta");
  });

  it("collapses runs of dashes into a single dash", () => {
    expect(slugify("salon---marta")).toBe("salon-marta");
  });

  it("strips characters outside [a-z0-9-]", () => {
    // Cyrillic and punctuation should drop, latin letters survive
    expect(slugify("Salon@Marta!")).toBe("salonmarta");
  });

  // Regression: business names from the registration form can be long.
  // The DB index assumes <60 chars + suffix, so the helper must truncate.
  it("truncates at the default max length of 60 chars", () => {
    const long = "a".repeat(120);
    expect(slugify(long).length).toBe(60);
  });

  it("respects a custom max length", () => {
    expect(slugify("salon marta skopje", 8)).toBe("salon-ma");
  });

  it("returns empty string for input with no slug-safe characters", () => {
    expect(slugify("!!! 🚀 !!!")).toBe("");
  });
});

describe("generateBusinessSlug", () => {
  // Freezing time gives us a deterministic suffix
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-19T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("appends a base36 timestamp suffix", () => {
    const result = generateBusinessSlug("Salon Marta");
    expect(result).toMatch(/^salon-marta-[0-9a-z]+$/);
  });

  // Regression: two calls within the same millisecond would collide. They
  // are very unlikely at human registration rates, but the format must
  // remain stable so this test pins the contract.
  it("produces a different suffix when Date.now changes", () => {
    const first = generateBusinessSlug("Salon Marta");
    vi.advanceTimersByTime(1);
    const second = generateBusinessSlug("Salon Marta");
    expect(first).not.toBe(second);
  });
});
