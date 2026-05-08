import type { DepositConfig } from "@bookit/types";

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
