// ─────────────────────────────────────────────────────────────────────────────
// Feature registry — the canonical catalogue of gateable capabilities.
//
// A **feature key** is referenced from source and must stay stable for years.
// A **module** is what a business buys, and is renamed, repriced and rebundled
// by whoever sells it. Those are different lifetimes, which is why they are two
// layers: see brain/05-Decisions/ADR-0013-Modules-Are-The-Unit-Of-Sale.md.
//
// Enabling a module grants keys. **All gating happens on a key**, through
// requireFeature() — never on a module, or the module layer becomes a second
// enforcement path and the two disagree the first time a bundle changes.
//
// → FEAT-17
// ─────────────────────────────────────────────────────────────────────────────

import type { SupportedLocale } from "@bookit/types";

/**
 * Every key in the product. Adding a capability means adding a key here first;
 * `requireFeature()` accepts nothing else, so a typo is a type error rather
 * than an endpoint that silently lets everybody through.
 */
export type FeatureKey =
  // ── Reservations (the base module) ──
  | "bookings"
  | "double_booking"
  | "recurring_appointments"
  | "deposits"
  | "ical_sync"
  | "analytics_export"
  // ── Records core (the shared spine under every vertical) ──
  | "records_core"
  // ── Dental ──
  | "dental_chart"
  | "dental_treatment_plan"
  | "dental_medical_flags";

/**
 * How a key is billed. `included` means it comes with the base and is not
 * separately sellable; `flat` is a per-month add-on; `metered` is counted.
 *
 * Only `metered` keys need FEAT-22 counters, and most keys will never be
 * metered — an on/off policy switch has nothing to count.
 */
export type CostBasis = "included" | "flat" | "metered";

/**
 * Whether a guard actually stands behind this key yet.
 *
 * **This field exists to stop the registry from lying.** A catalogue of keys is
 * easy to write and impossible to audit by reading it: `catalogued` says the key
 * exists for pricing and packaging but no code consults it, so switching it off
 * changes nothing. Promote a key to `enforced` in the same change that adds its
 * `requireFeature()` call, never before.
 */
export type EnforcementStatus = "enforced" | "catalogued";

export interface FeatureDefinition {
  key: FeatureKey;
  /** Display name per locale. mk is the primary market. */
  name: Record<SupportedLocale, string>;
  costBasis: CostBasis;
  status: EnforcementStatus;
}

export const FEATURES: readonly FeatureDefinition[] = [
  {
    key: "bookings",
    name: { mk: "Резервации", en: "Bookings", sq: "Rezervime" },
    costBasis: "included",
    status: "catalogued",
  },
  {
    key: "double_booking",
    name: { mk: "Двојно закажување", en: "Double booking", sq: "Rezervim i dyfishtë" },
    costBasis: "included",
    status: "catalogued",
  },
  {
    key: "recurring_appointments",
    name: {
      mk: "Повторливи термини",
      en: "Recurring appointments",
      sq: "Takime të përsëritura",
    },
    costBasis: "included",
    status: "catalogued",
  },
  {
    key: "deposits",
    name: { mk: "Депозити", en: "Deposits", sq: "Depozita" },
    costBasis: "included",
    status: "catalogued",
  },
  {
    key: "ical_sync",
    name: { mk: "iCal синхронизација", en: "iCal sync", sq: "Sinkronizim iCal" },
    costBasis: "flat",
    status: "catalogued",
  },
  {
    key: "analytics_export",
    name: { mk: "Извоз на аналитика", en: "Analytics export", sq: "Eksport i analitikës" },
    costBasis: "flat",
    status: "catalogued",
  },
  {
    key: "records_core",
    name: { mk: "Картички на клиенти", en: "Customer records", sq: "Dosje klientësh" },
    costBasis: "flat",
    status: "catalogued",
  },
  {
    key: "dental_chart",
    name: { mk: "Забен картон", en: "Dental chart", sq: "Karta dentare" },
    costBasis: "flat",
    status: "enforced",
  },
  {
    key: "dental_treatment_plan",
    name: { mk: "План за лекување", en: "Treatment plan", sq: "Plan trajtimi" },
    costBasis: "flat",
    status: "catalogued",
  },
  {
    key: "dental_medical_flags",
    name: {
      mk: "Медицински предупредувања",
      en: "Medical alerts",
      sq: "Paralajmërime mjekësore",
    },
    costBasis: "flat",
    status: "catalogued",
  },
];

const BY_KEY = new Map<string, FeatureDefinition>(FEATURES.map((f) => [f.key, f]));

export function getFeature(key: string): FeatureDefinition | undefined {
  return BY_KEY.get(key);
}

export function isFeatureKey(key: string): key is FeatureKey {
  return BY_KEY.has(key);
}
