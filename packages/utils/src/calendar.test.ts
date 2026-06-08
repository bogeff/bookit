import { describe, it, expect } from "vitest";
import { getMonthGrid, formatDateLocal } from "./calendar";

// ── getMonthGrid ──────────────────────────────────────────────────────────────

describe("getMonthGrid", () => {
  it("returns an array of 7-element weeks", () => {
    const grid = getMonthGrid(2026, 5); // June 2026
    for (const week of grid) {
      expect(week).toHaveLength(7);
    }
  });

  it("contains exactly the right number of days for the month", () => {
    const grid = getMonthGrid(2026, 5); // June → 30 days
    const dates = grid.flat().filter(Boolean) as Date[];
    expect(dates).toHaveLength(30);
    expect(dates[0].getDate()).toBe(1);
    expect(dates[29].getDate()).toBe(30);
  });

  it("pads the start of the first week with nulls for non-Monday firsts", () => {
    // 1 June 2026 is a Monday — no leading nulls
    const juneGrid = getMonthGrid(2026, 5);
    expect(juneGrid[0][0]).not.toBeNull();
    expect(juneGrid[0][0]?.getDate()).toBe(1);

    // 1 July 2026 is a Wednesday → 2 leading nulls (Mon, Tue)
    const julyGrid = getMonthGrid(2026, 6);
    expect(julyGrid[0][0]).toBeNull();
    expect(julyGrid[0][1]).toBeNull();
    expect(julyGrid[0][2]).not.toBeNull();
    expect(julyGrid[0][2]?.getDate()).toBe(1);
  });

  it("pads the end of the last week with nulls", () => {
    // June 2026: 1st is Monday, so week 5 = [29, 30, null×5]
    const grid = getMonthGrid(2026, 5);
    const lastWeek = grid[grid.length - 1];
    // Last non-null in the last week should be the 30th
    const dateCells = lastWeek.filter((c): c is Date => c !== null);
    expect(dateCells[dateCells.length - 1].getDate()).toBe(30);
    // Trailing nulls pad out the rest of the week
    const trailingNulls = lastWeek.filter((c) => c === null);
    expect(trailingNulls.length).toBeGreaterThan(0);
    expect(trailingNulls.length).toBeLessThan(7);
  });

  it("handles a month starting on Sunday correctly (Sun maps to index 6)", () => {
    // 1 March 2026 is a Sunday → 6 leading nulls
    const grid = getMonthGrid(2026, 2); // March
    const firstWeek = grid[0];
    const leadingNulls = firstWeek.filter((c) => c === null);
    expect(leadingNulls.length).toBe(6);
    expect(firstWeek[6]).not.toBeNull();
    expect(firstWeek[6]?.getDate()).toBe(1);
  });

  it("handles February in a leap year (29 days)", () => {
    const grid = getMonthGrid(2024, 1); // Feb 2024 (leap year)
    const dates = grid.flat().filter(Boolean) as Date[];
    expect(dates).toHaveLength(29);
    expect(dates[28].getDate()).toBe(29);
  });

  it("handles February in a non-leap year (28 days)", () => {
    const grid = getMonthGrid(2025, 1); // Feb 2025
    const dates = grid.flat().filter(Boolean) as Date[];
    expect(dates).toHaveLength(28);
  });

  it("returns Date objects in the correct month/year", () => {
    const grid = getMonthGrid(2026, 5); // June 2026
    const dates = grid.flat().filter(Boolean) as Date[];
    for (const d of dates) {
      expect(d.getFullYear()).toBe(2026);
      expect(d.getMonth()).toBe(5); // June = 5
    }
  });

  it("days are sequential with no gaps", () => {
    const grid = getMonthGrid(2026, 5);
    const dates = grid.flat().filter(Boolean) as Date[];
    for (let i = 1; i < dates.length; i++) {
      expect(dates[i].getDate()).toBe(dates[i - 1].getDate() + 1);
    }
  });

  it("total cells is always a multiple of 7", () => {
    // Test several months
    const cases: [number, number][] = [
      [2026, 0], // Jan
      [2026, 1], // Feb
      [2026, 5], // June
      [2026, 11], // Dec
      [2024, 1], // Feb leap
    ];
    for (const [y, m] of cases) {
      const total = getMonthGrid(y, m).flat().length;
      expect(total % 7).toBe(0);
    }
  });
});

// ── formatDateLocal ───────────────────────────────────────────────────────────

describe("formatDateLocal", () => {
  it("formats a date as YYYY-MM-DD", () => {
    expect(formatDateLocal(new Date(2026, 5, 1))).toBe("2026-06-01");
    expect(formatDateLocal(new Date(2026, 11, 31))).toBe("2026-12-31");
    expect(formatDateLocal(new Date(2026, 0, 1))).toBe("2026-01-01");
  });

  it("pads month and day with leading zeros", () => {
    const result = formatDateLocal(new Date(2026, 2, 5)); // March 5
    expect(result).toBe("2026-03-05");
  });
});
