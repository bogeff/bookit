import { describe, it, expect } from "vitest";
import {
  MODULES,
  BASE_MODULE,
  SELLABLE_MODULES,
  getModule,
  isModuleKey,
  resolveFeatures,
  resolveNav,
} from "./modules.js";
import { FEATURES, getFeature, isFeatureKey } from "./features.js";

// These are the registry's invariants, not its contents. Each one decays
// silently rather than breaking loudly, which is why they are pinned here
// rather than left to review. → ADR-0013
describe("module registry invariants", () => {
  it("has exactly one base module, and it is reservations", () => {
    const bases = MODULES.filter((m) => m.isBase);
    expect(bases).toHaveLength(1);
    expect(bases[0]!.key).toBe("reservations");
    expect(BASE_MODULE.key).toBe("reservations");
  });

  it("excludes the base from the sellable list", () => {
    expect(SELLABLE_MODULES.some((m) => m.isBase)).toBe(false);
    expect(SELLABLE_MODULES.map((m) => m.key)).toContain("dental");
  });

  it("has unique module keys", () => {
    const keys = MODULES.map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  // ADR-0013 decision 3. This is the property the ADR singles out as the one
  // that decays silently: a dental→restaurant edge would work fine until a
  // business bought one without the other.
  it("lets no module depend on a sibling", () => {
    const siblingKeys = new Set(MODULES.map((m) => m.key as string));
    const legal = new Set(["reservations", "records_core"]);

    for (const mod of MODULES) {
      for (const dep of mod.dependsOn) {
        expect(
          legal.has(dep),
          `${mod.key} depends on "${dep}", which is neither the base nor records_core`,
        ).toBe(true);
        // Belt and braces: `records_core` is a feature key, not a module, so a
        // dependency naming a *module* that is not the base is a sibling edge
        // however the type was satisfied.
        if (dep !== "reservations") {
          expect(
            siblingKeys.has(dep),
            `${mod.key} depends on sibling module "${dep}"`,
          ).toBe(false);
        }
      }
    }
  });

  it("grants only keys that exist in the feature registry", () => {
    for (const mod of MODULES) {
      for (const key of mod.grants) {
        expect(isFeatureKey(key), `${mod.key} grants unknown feature key "${key}"`).toBe(true);
      }
    }
  });

  it("grants no key twice within a module", () => {
    for (const mod of MODULES) {
      expect(new Set(mod.grants).size).toBe(mod.grants.length);
    }
  });

  // Two modules granting one key would make revocation ambiguous: switching the
  // dental module off would not take the key away if another module still
  // granted it, and nothing in the code would say so.
  it("grants no key from two different modules", () => {
    const owner = new Map<string, string>();
    for (const mod of MODULES) {
      for (const key of mod.grants) {
        expect(
          owner.has(key),
          `"${key}" is granted by both ${owner.get(key)} and ${mod.key}`,
        ).toBe(false);
        owner.set(key, mod.key);
      }
    }
  });

  it("names every module and feature in all three locales", () => {
    for (const mod of MODULES) {
      for (const locale of ["mk", "en", "sq"] as const) {
        expect(mod.name[locale], `${mod.key} name.${locale}`).toBeTruthy();
        expect(mod.description[locale], `${mod.key} description.${locale}`).toBeTruthy();
      }
    }
    for (const feature of FEATURES) {
      for (const locale of ["mk", "en", "sq"] as const) {
        expect(feature.name[locale], `${feature.key} name.${locale}`).toBeTruthy();
      }
    }
  });
});

// ADR-0013 decision 5, the second test the ADR calls out: a module that ships a
// table holding personal data and no erasure entry reopens the hole ADR-0011
// closed, one module at a time.
describe("erasure registry coverage", () => {
  it("covers every personal-data table with at least one entry", () => {
    for (const mod of MODULES) {
      for (const table of mod.tables) {
        if (!table.holdsPersonalData) continue;
        const entries = mod.personalData.filter((p) => p.model === table.model);
        expect(
          entries.length,
          `${mod.key} owns ${table.model} (personal data) with no erasure entry`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("writes no erasure entry for a model the module does not own", () => {
    for (const mod of MODULES) {
      const owned = new Set(mod.tables.map((t) => t.model));
      for (const entry of mod.personalData) {
        expect(
          owned.has(entry.model),
          `${mod.key} declares erasure for ${entry.model}, which it does not own`,
        ).toBe(true);
      }
    }
  });

  it("requires a reason whenever data is retained", () => {
    for (const mod of MODULES) {
      for (const entry of mod.personalData) {
        if (entry.treatment !== "retain_with_reason") continue;
        expect(
          entry.reason,
          `${mod.key} retains ${entry.model}.${entry.column} with no reason`,
        ).toBeTruthy();
      }
    }
  });

  it("declares no duplicate (model, column) pair", () => {
    for (const mod of MODULES) {
      const pairs = mod.personalData.map((p) => `${p.model}.${p.column}`);
      expect(new Set(pairs).size).toBe(pairs.length);
    }
  });
});

describe("resolveFeatures", () => {
  it("grants the base module's keys to a business with no modules at all", () => {
    const keys = resolveFeatures([]);
    expect(keys.has("bookings")).toBe(true);
    expect(keys.has("deposits")).toBe(true);
  });

  // The base is not stored in `business_modules`, so every caller passes a list
  // that omits it. Forgetting it must not switch off bookings.
  it("includes the base even when the caller omits it", () => {
    expect(resolveFeatures(["dental"]).has("bookings")).toBe(true);
  });

  it("grants the dental keys only once the dental module is on", () => {
    expect(resolveFeatures([]).has("dental_chart")).toBe(false);
    expect(resolveFeatures(["dental"]).has("dental_chart")).toBe(true);
  });

  // A `business_modules` row can outlive the module's registry entry across a
  // deploy. That must not take the business's portal down.
  it("ignores an unknown module key rather than throwing", () => {
    const keys = resolveFeatures(["dental", "module-that-was-removed"]);
    expect(keys.has("dental_chart")).toBe(true);
    expect(keys.has("bookings")).toBe(true);
  });

  it("is idempotent for a repeated module key", () => {
    expect(resolveFeatures(["dental", "dental"])).toEqual(resolveFeatures(["dental"]));
  });
});

describe("resolveNav", () => {
  it("shows no dental nav entry to a business without the module", () => {
    expect(resolveNav([]).map((e) => e.href)).not.toContain("/client/patients");
  });

  it("shows the patients entry once dental is on", () => {
    const hrefs = resolveNav(["dental"]).map((e) => e.href);
    expect(hrefs).toContain("/client/patients");
  });

  it("gates every nav entry on a key that exists", () => {
    for (const mod of MODULES) {
      for (const entry of mod.nav) {
        expect(isFeatureKey(entry.requires)).toBe(true);
        // An entry gated on a key its own module does not grant could never
        // render — a dead link in the registry.
        expect(
          [...mod.grants].includes(entry.requires),
          `${mod.key} nav "${entry.href}" requires "${entry.requires}", which it does not grant`,
        ).toBe(true);
      }
    }
  });
});

describe("lookup helpers", () => {
  it("finds a module by key and rejects an unknown one", () => {
    expect(getModule("dental")?.key).toBe("dental");
    expect(getModule("nope")).toBeUndefined();
    expect(isModuleKey("dental")).toBe(true);
    expect(isModuleKey("nope")).toBe(false);
  });

  it("finds a feature by key and rejects an unknown one", () => {
    expect(getFeature("dental_chart")?.costBasis).toBe("flat");
    expect(getFeature("nope")).toBeUndefined();
  });

  it("has unique feature keys", () => {
    const keys = FEATURES.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  // `status` is the field that stops the registry from lying about itself. If
  // this list grows, the change that grew it should have added a guard.
  it("records dental_chart as the only enforced key so far", () => {
    const enforced = FEATURES.filter((f) => f.status === "enforced").map((f) => f.key);
    expect(enforced).toEqual(["dental_chart"]);
  });

  it("bills nothing as metered yet, since no counters exist (FEAT-22)", () => {
    expect(FEATURES.filter((f) => f.costBasis === "metered")).toHaveLength(0);
  });
});
