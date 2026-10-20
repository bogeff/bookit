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
  mkDayRangeUtc,
  daysAheadMK,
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

describe("mkDayRangeUtc", () => {
  // Skopje is UTC+2 in summer, so the local day starts at 22:00Z the day before.
  it("covers the MK day, not the UTC day, in summer", () => {
    const { start, end } = mkDayRangeUtc("2026-05-18");
    expect(start.toISOString()).toBe("2026-05-17T22:00:00.000Z");
    expect(end.toISOString()).toBe("2026-05-18T22:00:00.000Z");
  });

  // UTC+1 in winter.
  it("covers the MK day in winter", () => {
    const { start, end } = mkDayRangeUtc("2026-01-15");
    expect(start.toISOString()).toBe("2026-01-14T23:00:00.000Z");
    expect(end.toISOString()).toBe("2026-01-15T23:00:00.000Z");
  });

  it("is half-open — the end is the next day's start", () => {
    expect(mkDayRangeUtc("2026-05-18").end.toISOString())
      .toBe(mkDayRangeUtc("2026-05-19").start.toISOString());
  });

  it("crosses a month boundary", () => {
    const { end } = mkDayRangeUtc("2026-05-31");
    expect(end.toISOString()).toBe("2026-05-31T22:00:00.000Z");
    expect(mkDayRangeUtc("2026-06-01").start.toISOString()).toBe("2026-05-31T22:00:00.000Z");
  });

  it("crosses a year boundary", () => {
    expect(mkDayRangeUtc("2026-12-31").end.toISOString())
      .toBe(mkDayRangeUtc("2027-01-01").start.toISOString());
  });

  // The spring-forward day is 23 hours long locally.
  it("handles the DST spring-forward day", () => {
    const { start, end } = mkDayRangeUtc("2026-03-29");
    const hours = (end.getTime() - start.getTime()) / (60 * 60 * 1000);
    expect(hours).toBe(23);
  });

  // The autumn day is 25 hours long.
  it("handles the DST fall-back day", () => {
    const { start, end } = mkDayRangeUtc("2026-10-25");
    const hours = (end.getTime() - start.getTime()) / (60 * 60 * 1000);
    expect(hours).toBe(25);
  });

  // The bug FIX-04 described: a 21:30 local booking in summer is 19:30Z, which
  // a `T00:00:00Z`..`T23:59:59Z` window happens to catch — but a 00:30 local
  // booking is 22:30Z on the PREVIOUS UTC date, and that one it misses.
  it("includes a just-after-midnight local booking the UTC window missed", () => {
    const { start, end } = mkDayRangeUtc("2026-05-18");
    const justAfterLocalMidnight = new Date("2026-05-17T22:30:00.000Z");
    expect(justAfterLocalMidnight >= start && justAfterLocalMidnight < end).toBe(true);
  });
});

describe("daysAheadMK", () => {
  const now = new Date("2026-05-18T10:00:00.000Z"); // 12:00 MK

  it("is 0 for today", () => {
    expect(daysAheadMK("2026-05-18", now)).toBe(0);
  });

  it("counts forward", () => {
    expect(daysAheadMK("2026-05-19", now)).toBe(1);
    expect(daysAheadMK("2026-08-16", now)).toBe(90);
  });

  it("is negative for the past", () => {
    expect(daysAheadMK("2026-05-17", now)).toBe(-1);
  });

  // Counts whole local days, so a late-evening "now" does not shift the answer.
  it("is unaffected by the time of day", () => {
    const lateEvening = new Date("2026-05-18T21:00:00.000Z"); // 23:00 MK
    expect(daysAheadMK("2026-05-19", lateEvening)).toBe(1);
  });

  // 22:30Z on the 17th is already the 18th in Skopje.
  it("uses the MK date of `now`, not the UTC date", () => {
    const afterLocalMidnight = new Date("2026-05-17T22:30:00.000Z");
    expect(daysAheadMK("2026-05-18", afterLocalMidnight)).toBe(0);
  });

  it("stays whole across a DST transition", () => {
    const beforeDst = new Date("2026-03-28T10:00:00.000Z");
    expect(daysAheadMK("2026-03-30", beforeDst)).toBe(2);
  });
});

// ── FIX-05 · mkLocalToUtc must not read the host timezone ─────────────────────
//
// It used to build `new Date("2026-05-19T00:00:00")` — an ISO string with no
// zone, which Node parses in the HOST's local time — then apply a correction
// that only cancelled out when the host was already UTC. On an
// America/Los_Angeles machine it returned 2026-05-19T05:00Z instead of
// 2026-05-18T22:00Z, seven hours out. Production containers run UTC, which is
// why this never showed up there.
//
// These assertions are absolute instants, so they fail on any host whose
// offset leaks back in. The suite is also run under several TZ values in CI.
describe("mkLocalToUtc — host independence", () => {
  it("resolves summer midnight to 22:00Z the previous day", () => {
    expect(mkLocalToUtc("2026-05-19", "00:00").toISOString()).toBe("2026-05-18T22:00:00.000Z");
  });

  it("resolves winter midnight to 23:00Z the previous day", () => {
    expect(mkLocalToUtc("2026-01-15", "00:00").toISOString()).toBe("2026-01-14T23:00:00.000Z");
  });

  it("resolves a summer business hour", () => {
    expect(mkLocalToUtc("2026-05-18", "09:00").toISOString()).toBe("2026-05-18T07:00:00.000Z");
  });

  it("resolves a winter business hour", () => {
    expect(mkLocalToUtc("2026-01-15", "09:00").toISOString()).toBe("2026-01-15T08:00:00.000Z");
  });

  it("resolves a late-evening time, which is next-day UTC in neither season", () => {
    expect(mkLocalToUtc("2026-05-18", "23:30").toISOString()).toBe("2026-05-18T21:30:00.000Z");
  });

  // The two-pass offset: midnight on the spring-forward date is still +1,
  // even though noon that day is +2. A single noon probe gets this wrong.
  it("uses the offset in force at the instant, not at noon of that date", () => {
    expect(mkLocalToUtc("2026-03-29", "00:00").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(mkLocalToUtc("2026-03-29", "12:00").toISOString()).toBe("2026-03-29T10:00:00.000Z");
  });

  it("handles the fall-back date the same way", () => {
    expect(mkLocalToUtc("2026-10-25", "00:00").toISOString()).toBe("2026-10-24T22:00:00.000Z");
    expect(mkLocalToUtc("2026-10-25", "12:00").toISOString()).toBe("2026-10-25T11:00:00.000Z");
  });

  // startOfDayMK is built on mkLocalToUtc, so it inherited the same bug.
  it("startOfDayMK lands on MK midnight, not host midnight", () => {
    expect(startOfDayMK(new Date("2026-05-18T15:00:00.000Z")).toISOString())
      .toBe("2026-05-17T22:00:00.000Z");
  });

  // 22:30Z on the 17th is already the 18th in Skopje, so its MK day starts
  // at that same instant.
  it("startOfDayMK uses the MK date of the instant", () => {
    expect(startOfDayMK(new Date("2026-05-17T22:30:00.000Z")).toISOString())
      .toBe("2026-05-17T22:00:00.000Z");
  });
});
