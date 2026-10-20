// Macedonia uses Europe/Skopje (CET = UTC+1, CEST = UTC+2 in summer)
export const MK_TIMEZONE = "Europe/Skopje";

// Format a UTC Date to a display string in Macedonia local time
export function formatMKDate(date: Date): string {
  return date.toLocaleDateString("mk-MK", {
    timeZone: MK_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatMKTime(date: Date): string {
  return date.toLocaleTimeString("mk-MK", {
    timeZone: MK_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatMKDateTime(date: Date): string {
  return `${formatMKDate(date)} ${formatMKTime(date)}`;
}

// Given a date string like "2026-04-10" and a time string like "09:30",
// produce a UTC Date object assuming the wall-clock time is in MK timezone.
// Turn a Skopje wall-clock date + time into the UTC instant it names.
//
// This reads the host's timezone NOWHERE. The previous implementation built
// `new Date(\`${dateStr}T${timeStr}:00\`)` — an ISO string with no zone, which
// Node parses in the *host's* local time — and then applied a correction that
// only cancelled out when the host was already UTC. On any other host the
// answer was wrong by the host's offset: on an America/Los_Angeles machine
// `mkLocalToUtc("2026-05-19", "00:00")` returned 2026-05-19T05:00Z instead of
// 2026-05-18T22:00Z, seven hours out.
//
// The fix is to interpret the wall clock as though it were UTC and then
// subtract Skopje's offset for that date — the same technique
// getMKOffsetMinutes() already uses, which probes an explicit `Z` instant and
// is therefore host-independent by construction. → FIX-05
export function mkLocalToUtc(dateStr: string, timeStr: string): Date {
  const [h, m] = timeStr.split(":").map(Number);
  const hh = String(h ?? 0).padStart(2, "0");
  const mm = String(m ?? 0).padStart(2, "0");

  const asIfUtc = Date.parse(`${dateStr}T${hh}:${mm}:00.000Z`);

  // Two passes, because the offset we need is the one in force at the answer,
  // and we do not know the answer yet. The first guess uses the offset at the
  // UTC-interpreted instant; the second re-reads it at the candidate. They
  // differ only within an hour or two of a DST changeover, which is exactly
  // where a single-pass guess gets the transition days wrong.
  const firstGuess = asIfUtc - mkOffsetAtInstant(asIfUtc) * 60_000;
  const refined = asIfUtc - mkOffsetAtInstant(firstGuess) * 60_000;

  return new Date(refined);
}

// Minutes Skopje is ahead of UTC at a given instant: +60 in winter, +120 in
// summer. Reads the host timezone nowhere — formatToParts is given an explicit
// instant and an explicit zone.
function mkOffsetAtInstant(instantMs: number): number {
  const parts = MK_FULL_FMT.formatToParts(new Date(instantMs));
  const get = (type: string) =>
    parseInt(parts.find((p) => p.type === type)?.value ?? "0", 10);
  // en-US with hour12:false emits "24" for midnight.
  const hour = get("hour") % 24;
  const wallClockAsUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    hour,
    get("minute"),
    get("second")
  );
  return (wallClockAsUtc - instantMs) / 60_000;
}

const MK_FULL_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: MK_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

// Add minutes to a Date, returning a new Date
export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

// Add hours to a Date, returning a new Date
export function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

// Difference in hours between two dates (a - b)
export function hoursBetween(a: Date, b: Date): number {
  return (a.getTime() - b.getTime()) / (1000 * 60 * 60);
}

// Return the start of a day in MK timezone as a UTC Date
export function startOfDayMK(date: Date): Date {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: MK_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const dateStr = fmt.format(date); // "YYYY-MM-DD"
  return mkLocalToUtc(dateStr, "00:00");
}

// Format a UTC Date as the MK-local "YYYY-MM-DD" calendar date.
// e.g. a Date with UTC 23:30 on Jan 14 is 00:30 on Jan 15 in MK winter.
const MK_DATE_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: MK_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatMKDateISO(date: Date): string {
  return MK_DATE_FMT.format(date);
}

// Format a UTC Date as the MK-local "HH:MM" wall clock time.
const MK_TIME_FMT_HHMM = new Intl.DateTimeFormat("en-GB", {
  timeZone: MK_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatMKTimeHHMM(date: Date): string {
  return MK_TIME_FMT_HHMM.format(date);
}

// Returns the MK timezone's UTC offset in minutes for the given calendar date.
// Uses noon UTC as the probe so DST transitions (which happen at 02:00–03:00
// local) cannot land us on either side of an offset jump. Example: returns
// 60 (UTC+1, CET) for winter dates and 120 (UTC+2, CEST) for summer dates.
//
// Caller-facing contract: pure function of the date string, no side effects.
export function getMKOffsetMinutes(dateStr: string): number {
  const probe = new Date(`${dateStr}T12:00:00Z`);
  const parts = MK_TIME_FMT_HHMM.formatToParts(probe);
  const h = parseInt(parts.find((p) => p.type === "hour")!.value, 10);
  const m = parseInt(parts.find((p) => p.type === "minute")!.value, 10);
  return h * 60 + m - 12 * 60;
}

// Convert an "HH:MM" local-MK string to "HH:MM" UTC for a given date.
// Used by the availability engine to translate stored business hours
// (stored as local Skopje wall-clock) into UTC for slot math.
//
// Why string-in, string-out: the slot engine compares times as "HH:MM"
// strings internally, so this stays a pure string transform without
// dragging Date objects through the pipeline.
export function mkLocalTimeToUtc(localTime: string, dateStr: string): string {
  const offsetMinutes = getMKOffsetMinutes(dateStr);
  const [h, m] = localTime.split(":").map(Number);
  // Mod 1440 to wrap across midnight in either direction safely.
  const utcMins = ((h * 60 + m - offsetMinutes) % 1440 + 1440) % 1440;
  const hh = String(Math.floor(utcMins / 60)).padStart(2, "0");
  const mm = String(utcMins % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// The UTC half-open interval [start, end) covering one MK calendar day.
//
// A "day" in Skopje is not a UTC day: MK is UTC+1 in winter and UTC+2 in
// summer, so 2026-05-18 locally runs from 2026-05-17T22:00Z to
// 2026-05-18T22:00Z. Querying `T00:00:00Z`–`T23:59:59Z` instead both misses
// the first hour or two of the local evening and reaches into the previous
// local day. → FIX-04
// ─────────────────────────────────────────────────────────────────────────────
export function mkDayRangeUtc(dateStr: string): { start: Date; end: Date } {
  const start = mkLocalToUtc(dateStr, "00:00");
  // The next calendar date, computed in plain date arithmetic so it crosses
  // month and year boundaries. Taking its own MK midnight handles the DST
  // transition days, where the local day is 23 or 25 hours long.
  const [y, m, d] = dateStr.split("-").map(Number);
  const next = new Date(Date.UTC(y as number, (m as number) - 1, (d as number) + 1));
  const nextStr = next.toISOString().slice(0, 10);
  return { start, end: mkLocalToUtc(nextStr, "00:00") };
}

// Whole days between today (MK) and a target MK calendar date. Negative when
// the date is in the past, 0 for today.
export function daysAheadMK(dateStr: string, now: Date = new Date()): number {
  const today = mkLocalToUtc(formatMKDateISO(now), "00:00");
  const target = mkLocalToUtc(dateStr, "00:00");
  return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}
