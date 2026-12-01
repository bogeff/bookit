// ─────────────────────────────────────────────────────────────────────────────
// Entitlements — which feature keys a business actually has.
//
// A business's modules live in `business_modules`; the registry in
// @bookit/config turns those into feature keys. **The base module is never
// stored**, so a business with no rows still gets everything Reservations
// grants — that is what makes "no business has zero modules" true in practice
// rather than only in the ADR.
//
// → FEAT-18 (the resolver half), ADR-0013
// ─────────────────────────────────────────────────────────────────────────────

import { resolveFeatures, type FeatureKey } from "@bookit/config";
import { prisma } from "../lib/prisma";

/**
 * The module keys currently enabled for a business.
 *
 * `disabledAt: null` is the whole test: a revoked module keeps its row so the
 * record of *when* it was on survives alongside the data written then
 * (ADR-0013 decision 4). Revocation hides and refuses; it never deletes.
 */
export async function getEnabledModules(businessId: string): Promise<string[]> {
  const rows = await prisma.businessModule.findMany({
    where: { businessId, disabledAt: null },
    select: { moduleKey: true },
  });
  return rows.map((r) => r.moduleKey);
}

/**
 * The feature keys a business has.
 *
 * One query, as FEAT-18 requires. **Deliberately not cached yet.** A cache on
 * the JWT would outlive a revocation by the token's lifetime, which is the
 * wrong failure direction for something that gates special-category health
 * data; and a process-local cache without an invalidation path is a bug that
 * only shows up after somebody cancels a module. → IMP-41
 */
export async function getBusinessFeatures(businessId: string): Promise<Set<FeatureKey>> {
  return resolveFeatures(await getEnabledModules(businessId));
}

export async function businessHasFeature(
  businessId: string,
  key: FeatureKey,
): Promise<boolean> {
  return (await getBusinessFeatures(businessId)).has(key);
}
