import { describe, it, expect } from "vitest";
import {
  addMinutes,
  addHours,
  hoursBetween,
  formatMKDate,
  formatMKTime,
  formatMKDateTime,
  mkLocalToUtc,
  startOfDayMK,
} from "./datetime";

describe("addMinutes", () => {
  it("adds positive minutes", () => {
    const base = new Date("2026-01-01T10:00:00Z");
    expect(addMinutes(base, 30).toISOString()).toBe("2026-01-01T10:30:00.000Z");
  });

  it("subtracts minutes with a negative value", () => {
    const base = new Date("2026-01-01T10:30:00Z");
    expect(addMinutes(base, -30).toISOString()).toBe("2026-01-01T10:00:00.000Z");
  });

  it("does not mutate the original date", () => {
    const base = new Date("2026-01-01T10:00:00Z");
    addMinutes(base, 60);
    expect(base.toISOString()).toBe("2026-01-01T10:00:00.000Z");
  });
});

describe("addHours", () => {
  it("adds positive hours", () => {
    const base = new Date("2026-01-01T10:00:00Z");
    expect(addHours(base, 2).toISOString()).toBe("2026-01-01T12:00:00.000Z");
  });

  it("subtracts hours with a negative value", () => {
    const base = new Date("2026-01-01T10:00:00Z");
    expect(addHours(base, -2).toISOString()).toBe("2026-01-01T08:00:00.000Z");
  });

  it("handles crossing midnight", () => {
    const base = new Date("2026-01-01T23:00:00Z");
    expect(addHours(base, 2).toISOString()).toBe("2026-01-02T01:00:00.000Z");
  });
});

describe("hoursBetween", () => {
  it("returns positive hours when a is after b", () => {
    const a = new Date("2026-01-01T12:00:00Z");
    const b = new Date("2026-01-01T10:00:00Z");
    expect(hoursBetween(a, b)).toBe(2);
  });

  it("returns negative hours when a is before b", () => {
    const a = new Date("2026-01-01T10:00:00Z");
    const b = new Date("2026-01-01T12:00:00Z");
    expect(hoursBetween(a, b)).toBe(-2);
  });

  it("returns 0 for equal dates", () => {
    const d = new Date("2026-01-01T10:00:00Z");
    expect(hoursBetween(d, d)).toBe(0);
  });

  it("returns fractional hours", () => {
    const a = new Date("2026-01-01T10:30:00Z");
    const b = new Date("2026-01-01T10:00:00Z");
    expect(hoursBetween(a, b)).toBe(0.5);
  });
});

describe("formatMKDate", () => {
  it("returns a string containing the year, month, and day", () => {
    const date = new Date("2026-04-15T10:00:00Z");
    const result = formatMKDate(date);
    expect(result).toContain("2026");
    expect(result).toContain("04");
    expect(result).toContain("15");
  });

  it("returns a non-empty string", () => {
    expect(formatMKDate(new Date())).toBeTruthy();
  });
});

describe("formatMKTime", () => {
  it("returns a HH:MM formatted time string", () => {
    // Any UTC time should produce a valid HH:MM in Skopje timezone
    const date = new Date("2026-06-15T08:00:00Z");
    const result = formatMKTime(date);
    expect(result).toMatch(/^\d{2}:\d{2}$/);
  });
});

describe("formatMKDateTime", () => {
  it("combines date and time with a space separator", () => {
    const date = new Date("2026-04-15T08:00:00Z");
    const result = formatMKDateTime(date);
    expect(result).toContain(" ");
    expect(result).toContain("2026");
  });

  it("equals formatMKDate + space + formatMKTime", () => {
    const date = new Date("2026-06-15T08:00:00Z");
    expect(formatMKDateTime(date)).toBe(`${formatMKDate(date)} ${formatMKTime(date)}`);
  });
});

describe("mkLocalToUtc", () => {
  it("returns a Date object", () => {
    expect(mkLocalToUtc("2026-06-15", "10:00")).toBeInstanceOf(Date);
  });

  it("round-trips: formatting result in MK timezone yields the input time", () => {
    const result = mkLocalToUtc("2026-06-15", "10:00");
    const formatted = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Skopje",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(result);
    expect(formatted).toBe("10:00");
  });

  it("round-trips for a winter date (CET = UTC+1)", () => {
    const result = mkLocalToUtc("2026-01-15", "09:30");
    const formatted = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Skopje",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(result);
    expect(formatted).toBe("09:30");
  });
});

describe("startOfDayMK", () => {
  it("returns a Date object", () => {
    expect(startOfDayMK(new Date("2026-06-15T15:00:00Z"))).toBeInstanceOf(Date);
  });

  it("result formats as 00:00 in MK timezone (true midnight)", () => {
    const date = new Date("2026-06-15T15:00:00Z");
    const result = startOfDayMK(date);
    const formatted = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Skopje",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(result);
    expect(formatted).toBe("00:00");
  });

  it("returns the start of the MK calendar day matching the input", () => {
    const date = new Date("2026-06-15T15:00:00Z"); // 17:00 MK — still June 15 in MK
    const result = startOfDayMK(date);
    const mkDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Skopje",
    }).format(result);
    expect(mkDate).toBe("2026-06-15");
  });
});
