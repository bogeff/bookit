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
