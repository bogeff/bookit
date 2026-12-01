// ─────────────────────────────────────────────────────────────────────────────
// Module registry — a module is what a business buys; keys are what code gates on.
//
// → brain/05-Decisions/ADR-0013-Modules-Are-The-Unit-Of-Sale.md, FEAT-64
//
// Four properties this file exists to hold, each with a test in modules.test.ts
// because each of them decays silently rather than breaking loudly:
//
//   1. Reservations is the base: always on, not sellable, not disableable.
//   2. A module may depend on the base or on `records_core` — **never on a
//      sibling.** No dental→restaurant edge, ever.
//   3. Every key a module grants exists in the feature registry.
//   4. A table holding personal data has an erasure entry. Otherwise each new
//      module quietly reopens the hole ADR-0011 closed.
// ─────────────────────────────────────────────────────────────────────────────

import type { SupportedLocale } from "@bookit/types";
import { isFeatureKey, type FeatureKey } from "./features.js";

export type ModuleKey = "reservations" | "dental";

/**
 * How an erasure request treats a column.
 * → ADR-0011 decision 8. The registry is `(model, column, treatment)`.
 */
export type ErasureTreatment =
  | "tombstone"
  | "clear"
  | "delete_row"
  | "retain_with_reason";

export interface PersonalDataEntry {
  /** Prisma model name, e.g. "Patient". */
  model: string;
  /** Column on that model, camelCase as TypeScript sees it. */
  column: string;
  treatment: ErasureTreatment;
  /** Required when the treatment is `retain_with_reason` — see the test. */
  reason?: string;
}

export interface OwnedTable {
  /** Prisma model name. */
  model: string;
  /** Database table, as `@@map` names it. */
  table: string;
  /**
   * Whether any column on it is personal data. `true` obliges the module to
   * carry at least one `personalData` entry for that model.
   */
  holdsPersonalData: boolean;
}

export interface NavEntry {
  /** Route under the client portal, e.g. "/client/patients". */
  href: string;
  label: Record<SupportedLocale, string>;
  /** The feature key that must be granted for this entry to render. */
  requires: FeatureKey;
}

export interface ModuleDefinition {
  key: ModuleKey;
  name: Record<SupportedLocale, string>;
  description: Record<SupportedLocale, string>;
  /**
   * The base module. Exactly one module is the base: it is always on, cannot be
   * sold and cannot be revoked, so no code path has to handle a business with
   * no modules.
   */
  isBase: boolean;
  /**
   * What enabling this module grants. Code gates on these, never on the module.
   */
  grants: readonly FeatureKey[];
  /**
   * Modules this one needs. Only the base and `records_core` are legal values —
   * a sibling edge is a test failure, not a code review conversation.
   */
  dependsOn: readonly ("reservations" | "records_core")[];
  tables: readonly OwnedTable[];
  nav: readonly NavEntry[];
  personalData: readonly PersonalDataEntry[];
}

export const MODULES: readonly ModuleDefinition[] = [
  {
    key: "reservations",
    name: { mk: "Резервации", en: "Reservations", sq: "Rezervime" },
    description: {
      mk: "Закажување термини, работно време, вработени и услуги. Основата — секогаш вклучена.",
      en: "Appointments, opening hours, staff and services. The base — always on.",
      sq: "Takime, orar pune, personel dhe sherbime. Baza — gjithmonë aktive.",
    },
    isBase: true,
    grants: [
      "bookings",
      "double_booking",
      "recurring_appointments",
      "deposits",
      "ical_sync",
      "analytics_export",
    ],
    dependsOn: [],
    // Deliberately empty: everything that exists today belongs to the base, and
    // enumerating thirty existing models here would duplicate [[Data-Model]]
    // without being read by anything. The base is never revoked, so the
    // erasure obligation on its tables is ADR-0011's own registry, not this one.
    tables: [],
    nav: [],
    personalData: [],
  },
  {
    key: "dental",
    name: { mk: "Забен картон", en: "Dental records", sq: "Dosje dentare" },
    description: {
      mk: "Забен картон по пациент со историја на интервенции по заб.",
      en: "A per-patient dental chart with the intervention history of every tooth.",
      sq: "Kartë dentare për pacient me historinë e ndërhyrjeve për çdo dhëmb.",
    },
    isBase: false,
    grants: ["dental_chart", "dental_treatment_plan", "dental_medical_flags"],
    dependsOn: ["reservations"],
    tables: [
      // `Patient` holds a name and a date of birth, so it is personal data.
      { model: "Patient", table: "patients", holdsPersonalData: true },
      // `ToothEvent` is clinical, and `detail`/`notes` must never hold personal
      // data (ADR-0011 decision 9). So the rows are special-category health data
      // keyed by `patientId` and hold no identifiers of their own — which is
      // exactly why erasing the `Patient` is sufficient and these rows survive.
      { model: "ToothEvent", table: "tooth_events", holdsPersonalData: false },
    ],
    nav: [
      {
        href: "/client/patients",
        label: { mk: "Пациенти", en: "Patients", sq: "Pacientë" },
        requires: "dental_chart",
      },
    ],
    personalData: [
      { model: "Patient", column: "firstName", treatment: "tombstone" },
      { model: "Patient", column: "lastName", treatment: "tombstone" },
      // Age drives clinical reading of the chart (a 7-year-old's primary teeth
      // are a finding, an adult's are not), but a date of birth is an
      // identifier. Cleared rather than tombstoned: the column is nullable and
      // a sentinel date would be read as a real one.
      { model: "Patient", column: "dateOfBirth", treatment: "clear" },
    ],
  },
];

const BY_KEY = new Map<string, ModuleDefinition>(MODULES.map((m) => [m.key, m]));

/** The one base module. Always on, for every business, with no row to prove it. */
export const BASE_MODULE: ModuleDefinition = MODULES.find((m) => m.isBase)!;

export function getModule(key: string): ModuleDefinition | undefined {
  return BY_KEY.get(key);
}

export function isModuleKey(key: string): key is ModuleKey {
  return BY_KEY.has(key);
}

/** The modules a business can be sold. The base is excluded by definition. */
export const SELLABLE_MODULES: readonly ModuleDefinition[] = MODULES.filter((m) => !m.isBase);

/**
 * Resolve enabled module keys to the feature keys they grant.
 *
 * **The base is always included**, whether or not it was passed in, because
 * there is no business without it — a caller that forgets it must not thereby
 * switch off bookings. Unknown keys are ignored rather than throwing: a module
 * removed from the registry while a `business_modules` row still names it is a
 * deployment ordering question, not a request to break the business's portal.
 */
export function resolveFeatures(enabledModuleKeys: readonly string[]): Set<FeatureKey> {
  const keys = new Set<FeatureKey>(BASE_MODULE.grants);
  for (const moduleKey of enabledModuleKeys) {
    const mod = BY_KEY.get(moduleKey);
    if (!mod) continue;
    for (const key of mod.grants) {
      if (isFeatureKey(key)) keys.add(key);
    }
  }
  return keys;
}

/** The nav entries a business with these modules should see, base first. */
export function resolveNav(enabledModuleKeys: readonly string[]): NavEntry[] {
  const granted = resolveFeatures(enabledModuleKeys);
  const entries: NavEntry[] = [];
  for (const mod of MODULES) {
    if (!mod.isBase && !enabledModuleKeys.includes(mod.key)) continue;
    for (const entry of mod.nav) {
      if (granted.has(entry.requires)) entries.push(entry);
    }
  }
  return entries;
}
