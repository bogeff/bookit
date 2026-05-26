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
export function mkLocalToUtc(dateStr: string, timeStr: string): Date {
  // Intl doesn't expose a simple "local to UTC" path — we construct an ISO
  // string and let the browser/runtime parse it, then adjust by offset.
  // For Node.js the simplest reliable approach:
  const naive = new Date(`${dateStr}T${timeStr}:00`);
  // Compute the offset for MK timezone at this moment
  const mkFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: MK_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = mkFormatter.formatToParts(naive);
  const get = (type: string) =>
    parseInt(parts.find((p) => p.type === type)?.value ?? "0", 10);
  const localMs = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second")
  );
  const offset = naive.getTime() - localMs;
  return new Date(naive.getTime() + offset);
}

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
