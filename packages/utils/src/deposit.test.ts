import { describe, it, expect } from "vitest";
import { calculateDeposit, calculateCancellationPenalty, resolveDepositConfig } from "./deposit";
import type { DepositConfig } from "@bookit/types";

const fixed = (amount: number): DepositConfig => ({ mode: "fixed", amount, deadlineHours: 24 });
const pct = (amount: number): DepositConfig => ({ mode: "percentage", amount, deadlineHours: 24 });

const PENALTY_DEFAULTS = {
  freeWindowHours: 24,
  penaltyWindowHours: 12,
  latePenaltyPercent: 50,
};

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

// ─────────────────────────────────────────────────────────────────────────────
// calculateCancellationPenalty — single source of truth for the 24h/12h
// cancellation policy. Tests pin every tier boundary so a future refactor
// can't silently change the customer-owed amount.
// ─────────────────────────────────────────────────────────────────────────────

describe("calculateCancellationPenalty", () => {
  it("returns free + amount 0 when more than 24h before appointment", () => {
    const r = calculateCancellationPenalty({
      servicePrice: 1000,
      hoursUntilAppointment: 48,
      ...PENALTY_DEFAULTS,
    });
    expect(r.tier).toBe("free");
    expect(r.amount).toBe(0);
  });

  it("treats exactly 24h before as free (window boundary is inclusive)", () => {
    const r = calculateCancellationPenalty({
      servicePrice: 1000,
      hoursUntilAppointment: 24,
      ...PENALTY_DEFAULTS,
    });
    expect(r.tier).toBe("free");
    expect(r.amount).toBe(0);
  });

  it("returns late + 50% for the 12–24h window", () => {
    const r = calculateCancellationPenalty({
      servicePrice: 1000,
      hoursUntilAppointment: 18,
      ...PENALTY_DEFAULTS,
    });
    expect(r.tier).toBe("late");
    expect(r.amount).toBe(500);
  });

  it("rounds the 50% penalty up for odd-priced services", () => {
    const r = calculateCancellationPenalty({
      servicePrice: 999,
      hoursUntilAppointment: 18,
      ...PENALTY_DEFAULTS,
    });
    // 999 * 0.5 = 499.5 → ceil → 500
    expect(r.amount).toBe(500);
  });

  it("returns no_show + full price for less than 12h before appointment", () => {
    const r = calculateCancellationPenalty({
      servicePrice: 1000,
      hoursUntilAppointment: 6,
      ...PENALTY_DEFAULTS,
    });
    expect(r.tier).toBe("no_show");
    expect(r.amount).toBe(1000);
  });

  it("treats exactly 12h before as no_show (boundary is exclusive of late tier)", () => {
    const r = calculateCancellationPenalty({
      servicePrice: 1000,
      hoursUntilAppointment: 11.999,
      ...PENALTY_DEFAULTS,
    });
    expect(r.tier).toBe("no_show");
    expect(r.amount).toBe(1000);
  });

  it("returns free + 0 for a zero-priced service regardless of timing", () => {
    const r = calculateCancellationPenalty({
      servicePrice: 0,
      hoursUntilAppointment: 1,
      ...PENALTY_DEFAULTS,
    });
    expect(r.tier).toBe("free");
    expect(r.amount).toBe(0);
  });

  it("treats negative hours (already-passed appointment) as no_show", () => {
    const r = calculateCancellationPenalty({
      servicePrice: 1000,
      hoursUntilAppointment: -2,
      ...PENALTY_DEFAULTS,
    });
    expect(r.tier).toBe("no_show");
    expect(r.amount).toBe(1000);
  });

  it("respects a custom late-window percent", () => {
    const r = calculateCancellationPenalty({
      servicePrice: 1000,
      hoursUntilAppointment: 18,
      freeWindowHours: 24,
      penaltyWindowHours: 12,
      latePenaltyPercent: 30,
    });
    expect(r.tier).toBe("late");
    expect(r.amount).toBe(300);
  });

  it("clamps a negative percent to 0", () => {
    const r = calculateCancellationPenalty({
      servicePrice: 1000,
      hoursUntilAppointment: 18,
      freeWindowHours: 24,
      penaltyWindowHours: 12,
      latePenaltyPercent: -10,
    });
    expect(r.amount).toBe(0);
  });

  it("clamps a percent above 100 to 100", () => {
    const r = calculateCancellationPenalty({
      servicePrice: 1000,
      hoursUntilAppointment: 18,
      freeWindowHours: 24,
      penaltyWindowHours: 12,
      latePenaltyPercent: 150,
    });
    expect(r.amount).toBe(1000);
  });

  it("respects custom free/penalty window hours", () => {
    // Business with stricter policy: free only if > 48h, no-show < 24h
    const r = calculateCancellationPenalty({
      servicePrice: 1000,
      hoursUntilAppointment: 30,
      freeWindowHours: 48,
      penaltyWindowHours: 24,
      latePenaltyPercent: 25,
    });
    expect(r.tier).toBe("late");
    expect(r.amount).toBe(250);
  });

  it("treats hoursUntilAppointment === penaltyWindow as late, not no_show", () => {
    // At exactly the boundary, customer should get the milder tier.
    const r = calculateCancellationPenalty({
      servicePrice: 1000,
      hoursUntilAppointment: 12,
      ...PENALTY_DEFAULTS,
    });
    expect(r.tier).toBe("late");
    expect(r.amount).toBe(500);
  });
});

describe("resolveDepositConfig — precedence", () => {
  const businessConfig: DepositConfig = { mode: "percentage", amount: 20, deadlineHours: 48 };

  it("returns null when the service does not require a deposit", () => {
    expect(
      resolveDepositConfig(
        { noShowDeposit: false, depositType: "fixed", depositValue: 500 },
        businessConfig
      )
    ).toBeNull();
  });

  it("an active business config never creates a requirement on its own", () => {
    expect(
      resolveDepositConfig(
        { noShowDeposit: false, depositType: null, depositValue: null },
        businessConfig
      )
    ).toBeNull();
  });

  it("prefers the service's own type and value", () => {
    expect(
      resolveDepositConfig(
        { noShowDeposit: true, depositType: "fixed", depositValue: 300 },
        businessConfig
      )
    ).toEqual({ mode: "fixed", amount: 300, deadlineHours: 48 });
  });

  it("falls back to the business config when the service sets no amount", () => {
    expect(
      resolveDepositConfig(
        { noShowDeposit: true, depositType: null, depositValue: null },
        businessConfig
      )
    ).toEqual(businessConfig);
  });

  it("falls back when the service has a type but no value", () => {
    expect(
      resolveDepositConfig(
        { noShowDeposit: true, depositType: "percentage", depositValue: null },
        businessConfig
      )
    ).toEqual(businessConfig);
  });

  it("returns null when required but neither level is configured", () => {
    expect(
      resolveDepositConfig({ noShowDeposit: true, depositType: null, depositValue: null }, null)
    ).toBeNull();
  });

  it("defaults deadlineHours to 0 when there is no business config", () => {
    expect(
      resolveDepositConfig({ noShowDeposit: true, depositType: "fixed", depositValue: 100 }, null)
    ).toEqual({ mode: "fixed", amount: 100, deadlineHours: 0 });
  });

  // The divergence DISC-01 recorded: the endpoint used Math.round and no clamp.
  // Routing through calculateDeposit makes both paths ceil-and-clamp.
  it("the resolved config feeds calculateDeposit's ceiling, not a round", () => {
    const cfg = resolveDepositConfig(
      { noShowDeposit: true, depositType: "percentage", depositValue: 10 },
      null
    );
    expect(calculateDeposit(24, cfg!)).toBe(3); // Math.round would give 2
  });

  it("the resolved config is clamped to the service price on the fixed path", () => {
    const cfg = resolveDepositConfig(
      { noShowDeposit: true, depositType: "fixed", depositValue: 900 },
      null
    );
    expect(calculateDeposit(500, cfg!)).toBe(500); // the endpoint charged 900
  });
});
