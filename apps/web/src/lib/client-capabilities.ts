/**
 * What a client-portal role may do — the F-1 decision, in one place.
 *
 * The design handoff asked us to choose between **hiding** what a
 * `clientManager` may not use and **showing it read-only with an explanation**.
 * The answer is not uniform, and it is not the one that looks obvious: the API
 * gates far more *writes* than *reads*, so hiding by default would take away
 * pages a manager is explicitly allowed to open.
 *
 * The rule, derived from the guards in `apps/api/src/routes/client.routes.ts`
 * rather than from the capability table (which the code outranks — vault R7):
 *
 *   - A gated **write** → show the screen, disable the control, say why.
 *   - A gated **read**  → hide it. The endpoint answers 403 and there is
 *                         nothing to render.
 *
 * Only two reads are gated: `GET /client/business/deposit` and
 * `GET /client/analytics`. Everything else a manager may open.
 *
 * → Backlog DISC-31, design handoff §9 F-1, [[Roles-and-Permissions]]
 */

export type ClientRole = "clientAdmin" | "clientManager";

export interface ClientCapabilities {
  /** PATCH /client/business — clientAdmin only. Profile is viewable by both. */
  manageBusinessProfile: boolean;
  /** POST /client/business/calendar-sync — clientAdmin only. */
  manageCalendarSync: boolean;
  /** POST/PATCH/DELETE /client/services, PUT /client/services/reorder. */
  manageServices: boolean;
  /** POST/PATCH/DELETE /client/staff, PUT /client/staff/:id/schedule. */
  manageStaff: boolean;
  /** PUT /client/business/hours — clientAdmin only. Hours are viewable by both. */
  manageBusinessHours: boolean;
  /** POST/DELETE /client/business/closures — clientAdmin only. */
  manageClosures: boolean;
  /** GET and PUT /client/business/deposit are BOTH clientAdmin-only — hide it. */
  viewDepositConfig: boolean;
  /** GET /client/analytics is clientAdmin-only — hide the revenue tiles. */
  viewAnalytics: boolean;
  /**
   * PUT /client/subscription is open to BOTH roles today, which contradicts the
   * "no finance" line in [[Roles-and-Permissions]]. Filed as DISC-34; the UI
   * follows the API until that is settled, rather than inventing a gate the
   * server does not enforce.
   */
  changeSubscription: boolean;
}

const CLIENT_ADMIN: ClientCapabilities = {
  manageBusinessProfile: true,
  manageCalendarSync: true,
  manageServices: true,
  manageStaff: true,
  manageBusinessHours: true,
  manageClosures: true,
  viewDepositConfig: true,
  viewAnalytics: true,
  changeSubscription: true,
};

const CLIENT_MANAGER: ClientCapabilities = {
  manageBusinessProfile: false,
  manageCalendarSync: false,
  manageServices: false,
  manageStaff: false,
  manageBusinessHours: false,
  manageClosures: false,
  viewDepositConfig: false,
  viewAnalytics: false,
  changeSubscription: true,
};

/**
 * Cosmetic only. The API is the security boundary — this decides what is worth
 * rendering, never what is allowed.
 */
export function clientCapabilities(role: string | null | undefined): ClientCapabilities {
  return role === "clientAdmin" ? CLIENT_ADMIN : CLIENT_MANAGER;
}

/** True when the role may not write here, so the screen renders read-only. */
export function isReadOnly(capable: boolean): boolean {
  return !capable;
}
