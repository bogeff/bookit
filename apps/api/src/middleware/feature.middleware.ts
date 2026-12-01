// ─────────────────────────────────────────────────────────────────────────────
// requireFeature() — the single enforcement point for entitlements.
//
// Sits alongside requireRole() and tenantGuard, and follows the same rule: the
// frontend hides, **the API refuses**. → ADR-0003, FEAT-19
//
// Gating is on a feature *key*, never on a module. ADR-0013 decision 1: the
// module layer resolves to keys and then gets out of the way, so repricing or
// rebundling never touches source.
// ─────────────────────────────────────────────────────────────────────────────

import { Request, Response, NextFunction } from "express";
import type { FeatureKey } from "@bookit/config";
import { getBusinessFeatures } from "../services/entitlements.service";

/**
 * Requires that the request's business has `key` granted.
 *
 * Must run after authenticate() + tenantGuard, because entitlement is a
 * property of a business and the business comes from the JWT. A request with no
 * business scope is refused rather than waved through — an internal role
 * reaching a client-scoped clinical route is a routing mistake, and the safe
 * reading of a mistake here is "no".
 */
export function requireFeature(key: FeatureKey) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const businessId = req.user?.businessId;
    if (!businessId) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "No business scope in token" },
      });
      return;
    }

    try {
      const features = await getBusinessFeatures(businessId);
      if (!features.has(key)) {
        res.status(403).json({
          success: false,
          error: {
            code: "FEATURE_NOT_ENABLED",
            message: "This module is not enabled for your business",
            // The key, not the module: the caller may need to know what to buy,
            // and the module that grants it can be renamed at will.
            feature: key,
          },
        });
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Refuses an impersonated session.
 *
 * **Clinical records are excluded from impersonation by default** — DISC-22.
 * A platform admin silently reading a patient's dental record is a materially
 * different act from reading their haircut booking: it is GDPR Article 9 data,
 * and for health records *who looked* is itself a record Calendra does not keep
 * (no endpoint audits reads today).
 *
 * DISC-22 offers two answers — exclude by default, or an explicit audited
 * break-glass path — and has not been settled. This is the reversible half: a
 * break-glass path can be added later, whereas health data read under an
 * admin's ghost session cannot be un-read.
 */
export function denyImpersonation(req: Request, res: Response, next: NextFunction): void {
  if (req.user?.impersonating) {
    res.status(403).json({
      success: false,
      error: {
        code: "IMPERSONATION_FORBIDDEN",
        message: "Clinical records are not accessible during impersonation",
      },
    });
    return;
  }
  next();
}
