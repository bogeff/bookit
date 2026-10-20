import type { DepositConfig, DepositMode } from "@bookit/types";

// Calculate the deposit amount for a given service price.
// This is a pure function — the API ALWAYS recalculates this server-side.
// The frontend may use this for display purposes only.
export function calculateDeposit(
  servicePrice: number,
  config: DepositConfig
): number {
  if (config.mode === "fixed") {
    return Math.min(config.amount, servicePrice);
  }
  // percentage mode
  const pct = Math.max(0, Math.min(100, config.amount));
  return Math.ceil((servicePrice * pct) / 100);
}

// ─────────────────────────────────────────────────────────────────────────────
// Cancellation penalty — single source of truth used by the API to compute
// the amount owed when a customer cancels. The split between the three
// windows (free / late / no-show) lives in CLAUDE.md.
//
// Pure function: no DB, no clock — callers supply hoursUntilAppointment so
// the same logic can be re-used in tests, the customer-facing display, and
// the internal cancellation endpoint.
// ─────────────────────────────────────────────────────────────────────────────

export interface PenaltyInput {
  servicePrice: number;
  hoursUntilAppointment: number;
  // Defaults: 24h free window, 12h no-show window, 50% in between. The
  // ranges are configurable so tests can pin specific scenarios without
  // depending on the shipping defaults.
  freeWindowHours: number;
  penaltyWindowHours: number;
  latePenaltyPercent: number;
}

export interface PenaltyResult {
  amount: number; // MKD owed; 0 means free cancel
  tier: "free" | "late" | "no_show";
}

export function calculateCancellationPenalty(input: PenaltyInput): PenaltyResult {
  const { servicePrice, hoursUntilAppointment, freeWindowHours, penaltyWindowHours, latePenaltyPercent } = input;

  if (servicePrice <= 0) return { amount: 0, tier: "free" };

  if (hoursUntilAppointment >= freeWindowHours) {
    return { amount: 0, tier: "free" };
  }

  if (hoursUntilAppointment < penaltyWindowHours) {
    // < 12h: full amount, treated as no-show
    return { amount: servicePrice, tier: "no_show" };
  }

  // 12h–24h: percentage of price, rounded up so a 50% charge on an odd
  // price never under-collects (999 * 0.5 → 500, not 499).
  const pct = Math.max(0, Math.min(100, latePenaltyPercent));
  return {
    amount: Math.ceil((servicePrice * pct) / 100),
    tier: "late",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Precedence between the two places a deposit can be configured.
//
// `Service.noShowDeposit` decides WHETHER a deposit is due — that is a
// per-service judgement; a 200 MKD trim and a 5,000 MKD treatment do not carry
// the same no-show risk. The AMOUNT comes from the service's own
// depositType/depositValue when both are set, and falls back to the
// business-level DepositConfig when they are not.
//
// The fallback never creates a deposit requirement on its own: a service with
// `noShowDeposit: false` is free to book regardless of the business config.
//
// Callers pass `businessConfig: null` when the business row is missing or
// `isActive` is false.
// ─────────────────────────────────────────────────────────────────────────────

export interface ServiceDepositFields {
  noShowDeposit: boolean;
  depositType: DepositMode | null;
  depositValue: number | null;
}

export function resolveDepositConfig(
  service: ServiceDepositFields,
  businessConfig: DepositConfig | null
): DepositConfig | null {
  if (!service.noShowDeposit) return null;

  if (service.depositType && service.depositValue != null) {
    return {
      mode: service.depositType,
      amount: service.depositValue,
      // The deadline is only ever configured at business grain.
      deadlineHours: businessConfig?.deadlineHours ?? 0,
    };
  }

  return businessConfig;
}
