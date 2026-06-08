/**
 * Calendar utilities used for the public booking flow date picker.
 */

/**
 * Builds a Mon-first month grid for the given year/month.
 *
 * Returns an array of weeks; each week is an array of 7 entries.
 * Padding cells at the start (before the 1st) and end (after the last) are
 * represented as `null`.
 *
 * Example for June 2026 (1st = Monday):
 *   week 0: [Date(June 1), Date(June 2), ..., Date(June 7)]
 *   week 1: [Date(June 8), ...]
 *   ...
 */
export function getMonthGrid(year: number, month: number): Array<Array<Date | null>> {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  // Convert JS day index (0 = Sun … 6 = Sat) to Mon-based (0 = Mon … 6 = Sun)
  const startDow = (firstDay.getDay() + 6) % 7;

  const cells: Array<Date | null> = [
    ...Array<null>(startDow).fill(null),
    ...Array.from({ length: lastDay.getDate() }, (_, i) => new Date(year, month, i + 1)),
  ];

  // Pad to a complete week boundary
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: Array<Array<Date | null>> = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

/**
 * Formats a Date as "YYYY-MM-DD" (local midnight, not UTC).
 * Identical to the helper used in SlotPicker so both sides agree on date
 * strings when comparing selectedDate === cell.
 */
export function formatDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
