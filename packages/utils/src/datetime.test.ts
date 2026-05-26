import { describe, it, expect } from "vitest";
import {
  addMinutes,
  addHours,
  hoursBetween,
  formatMKDate,
  formatMKTime,
  formatMKDateTime,
  formatMKDateISO,
  formatMKTimeHHMM,
  getMKOffsetMinutes,
  mkLocalTimeToUtc,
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

  // Regression: a winter date in CET must produce a UTC timestamp one hour
  // earlier. Pin the contract so any future refactor of the offset math
  // cannot silently shift times by an hour.
  it("returns 08:30 UTC for 09:30 MK on a January day (CET = UTC+1)", () => {
    const result = mkLocalToUtc("2026-01-15", "09:30");
    expect(result.toISOString()).toBe("2026-01-15T08:30:00.000Z");
  });

  // Regression: a summer date in CEST must produce a UTC timestamp two
  // hours earlier (DST adjustment).
  it("returns 08:30 UTC for 10:30 MK on a July day (CEST = UTC+2)", () => {
    const result = mkLocalToUtc("2026-07-15", "10:30");
    expect(result.toISOString()).toBe("2026-07-15T08:30:00.000Z");
  });

  // Regression: noon on a DST transition day is unambiguous on both sides
  // of the spring-forward switch (which happens at 03:00 → 04:00).
  // Reading 12:00 MK on 2026-03-29 should be 10:00 UTC (CEST = UTC+2).
  // NOTE: 02:00–03:00 local on the transition day itself is a known
  // ambiguous edge case — Intl's offset probe returns the post-jump
  // offset, so 02:30 mk_local_to_utc results may be one hour off.
  // See FINDINGS.md for the audit note.
  it("handles a non-ambiguous time on the DST spring-forward transition day", () => {
    const result = mkLocalToUtc("2026-03-29", "12:00");
    expect(result.toISOString()).toBe("2026-03-29T10:00:00.000Z");
  });

  // Regression: ensures the helper is symmetric across formatMK* functions.
  it("composes cleanly with formatMKDate / formatMKTime", () => {
    const utc = mkLocalToUtc("2026-06-15", "14:30");
    // 14:30 MK in June (CEST) = 12:30 UTC
    expect(utc.getUTCHours()).toBe(12);
    expect(utc.getUTCMinutes()).toBe(30);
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

// ─────────────────────────────────────────────────────────────────────────────
// formatMKDateISO / formatMKTimeHHMM — the canonical "YYYY-MM-DD" / "HH:MM"
// formatters used to derive existing-booking fields when patching only one
// of date/time. Regressions here would silently shift a booking by a day on
// MK midnight.
// ─────────────────────────────────────────────────────────────────────────────

describe("formatMKDateISO", () => {
  it("returns ISO calendar date in MK timezone", () => {
    // 21:30 UTC on June 14 = 23:30 MK (CEST) = still June 14
    expect(formatMKDateISO(new Date("2026-06-14T21:30:00Z"))).toBe("2026-06-14");
  });

  it("rolls over to the next day at MK midnight (CEST = UTC+2)", () => {
    // 22:30 UTC on June 14 = 00:30 MK June 15
    expect(formatMKDateISO(new Date("2026-06-14T22:30:00Z"))).toBe("2026-06-15");
  });

  it("rolls over to the next day at MK midnight (CET = UTC+1, winter)", () => {
    // 23:30 UTC on Jan 14 = 00:30 MK Jan 15
    expect(formatMKDateISO(new Date("2026-01-14T23:30:00Z"))).toBe("2026-01-15");
  });

  it("output is always YYYY-MM-DD", () => {
    expect(formatMKDateISO(new Date("2026-06-15T10:00:00Z"))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("formatMKTimeHHMM", () => {
  it("returns HH:MM in MK timezone", () => {
    // 08:00 UTC on June 15 = 10:00 MK (CEST)
    expect(formatMKTimeHHMM(new Date("2026-06-15T08:00:00Z"))).toBe("10:00");
  });

  it("returns 24-hour format", () => {
    // 22:30 UTC on June 15 = 00:30 MK June 16
    expect(formatMKTimeHHMM(new Date("2026-06-15T22:30:00Z"))).toBe("00:30");
  });

  it("output is always HH:MM", () => {
    expect(formatMKTimeHHMM(new Date())).toMatch(/^\d{2}:\d{2}$/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// getMKOffsetMinutes — used by the availability engine. Must return UTC+1 in
// MK winter and UTC+2 in summer. Probes noon UTC to dodge DST ambiguity.
// ─────────────────────────────────────────────────────────────────────────────

describe("getMKOffsetMinutes", () => {
  it("returns 60 minutes for winter dates (CET = UTC+1)", () => {
    expect(getMKOffsetMinutes("2026-01-15")).toBe(60);
  });

  it("returns 120 minutes for summer dates (CEST = UTC+2)", () => {
    expect(getMKOffsetMinutes("2026-07-15")).toBe(120);
  });

  it("returns 120 minutes on a clearly post-DST-transition date", () => {
    // Spring-forward in EU happens last Sunday of March → 2026-03-29.
    // April 1 is unambiguously in CEST.
    expect(getMKOffsetMinutes("2026-04-01")).toBe(120);
  });

  it("returns 60 minutes on a clearly pre-DST date", () => {
    // March 1 is in CET (fall-back happened the previous Oct).
    expect(getMKOffsetMinutes("2026-03-01")).toBe(60);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// mkLocalTimeToUtc — string-in/string-out wall-clock conversion used by the
// availability slot engine. Combines the canonical date offset with HH:MM math
// in a single call so callers don't repeat the formula three times.
// ─────────────────────────────────────────────────────────────────────────────

describe("mkLocalTimeToUtc", () => {
  it("converts MK summer wall time to UTC (CEST = UTC+2)", () => {
    // 10:00 MK in July → 08:00 UTC
    expect(mkLocalTimeToUtc("10:00", "2026-07-15")).toBe("08:00");
  });

  it("converts MK winter wall time to UTC (CET = UTC+1)", () => {
    // 10:00 MK in January → 09:00 UTC
    expect(mkLocalTimeToUtc("10:00", "2026-01-15")).toBe("09:00");
  });

  it("handles midnight wrap going backwards (00:30 MK summer → 22:30 UTC prev)", () => {
    // 00:30 MK CEST = -2h = 22:30 UTC the previous day. The function returns
    // wall time only — caller is responsible for handling the day shift.
    expect(mkLocalTimeToUtc("00:30", "2026-07-15")).toBe("22:30");
  });

  it("preserves zero-padding in output", () => {
    expect(mkLocalTimeToUtc("09:05", "2026-07-15")).toBe("07:05");
  });

  // Regression: a previous implementation had three separate copies of this
  // formula; consolidating them must not break the summer offset.
  it("matches the offset implied by getMKOffsetMinutes for the same date", () => {
    const result = mkLocalTimeToUtc("12:00", "2026-07-15");
    const offset = getMKOffsetMinutes("2026-07-15");
    // 12:00 MK - 120 min = 10:00 UTC
    expect(result).toBe(`${String(12 - offset / 60).padStart(2, "0")}:00`);
  });
});
