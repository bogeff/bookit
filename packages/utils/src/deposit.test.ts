import { describe, it, expect } from "vitest";
import { calculateDeposit } from "./deposit";
import type { DepositConfig } from "@bookit/types";

const fixed = (amount: number): DepositConfig => ({ mode: "fixed", amount, deadlineHours: 24 });
const pct = (amount: number): DepositConfig => ({ mode: "percentage", amount, deadlineHours: 24 });

describe("calculateDeposit — fixed mode", () => {
  it("returns the fixed amount when less than price", () => {
    expect(calculateDeposit(1000, fixed(200))).toBe(200);
  });

  it("caps at the service price when fixed amount exceeds price", () => {
    expect(calculateDeposit(100, fixed(300))).toBe(100);
  });

  it("returns 0 when fixed amount is 0", () => {
    expect(calculateDeposit(1000, fixed(0))).toBe(0);
  });

  it("returns service price when fixed amount equals price", () => {
    expect(calculateDeposit(500, fixed(500))).toBe(500);
  });
});

describe("calculateDeposit — percentage mode", () => {
  it("calculates percentage of price", () => {
    expect(calculateDeposit(1000, pct(50))).toBe(500);
  });

  it("rounds up (ceiling) for fractional results", () => {
    // 33% of 100 = 33.0 → 33; 33% of 10 = 3.3 → 4
    expect(calculateDeposit(100, pct(33))).toBe(33);
    expect(calculateDeposit(10, pct(33))).toBe(4);
  });

  it("returns 0 for 0%", () => {
    expect(calculateDeposit(1000, pct(0))).toBe(0);
  });

  it("returns full price for 100%", () => {
    expect(calculateDeposit(1000, pct(100))).toBe(1000);
  });

  it("clamps negative percentage to 0", () => {
    expect(calculateDeposit(1000, pct(-10))).toBe(0);
  });

  it("clamps percentage over 100 to full price", () => {
    expect(calculateDeposit(1000, pct(150))).toBe(1000);
  });

  // Regression: services can be priced with decimals (e.g. 99.50 MKD).
  // The deposit ceiling must still produce an integer.
  it("ceilings a non-integer percentage result", () => {
    // 50% of 99.50 = 49.75 → ceil → 50
    expect(calculateDeposit(99.5, pct(50))).toBe(50);
  });

  it("ceilings a percentage that produces a small fraction", () => {
    // 5% of 19 = 0.95 → ceil → 1
    expect(calculateDeposit(19, pct(5))).toBe(1);
  });
});

// Regression: 0% on a free service (price = 0) must return 0, not throw.
describe("calculateDeposit — zero/edge prices", () => {
  it("returns 0 when service price is 0", () => {
    expect(calculateDeposit(0, fixed(100))).toBe(0);
    expect(calculateDeposit(0, pct(50))).toBe(0);
  });
});
