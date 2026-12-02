// The internal portal's page map. The sidebar, the header breadcrumb and the
// ⌘K palette all read it, so adding a page is one row here rather than three
// edits that drift apart.
//
// `key` is a LanguageContext key; `fallback` is used when a language is missing
// it, matching the `t.foo ?? "Foo"` pattern used across the portal.

export interface PortalPage {
  href: string;
  key: string;
  fallback: string;
}

/** Top-level pages, in sidebar order. */
export const INTERNAL_PAGES: readonly PortalPage[] = [
  { href: "/internal/dashboard", key: "dashboard", fallback: "Dashboard" },
  { href: "/internal/businesses", key: "businesses", fallback: "Businesses" },
  { href: "/internal/appointments", key: "bookingsNav", fallback: "Bookings" },
  { href: "/internal/subscriptions", key: "subscriptions", fallback: "Subscriptions" },
  { href: "/internal/payouts", key: "payouts", fallback: "Payouts" },
  { href: "/internal/config", key: "configuration", fallback: "Configuration" },
];

/**
 * The five configuration sections. `/internal/config` itself is the email
 * templates page, so it leads the list rather than getting its own row.
 */
export const INTERNAL_CONFIG_PAGES: readonly PortalPage[] = [
  { href: "/internal/config", key: "emailTemplates", fallback: "Email templates" },
  { href: "/internal/config/subscription-models", key: "subscriptionModels", fallback: "Subscription models" },
  { href: "/internal/config/homepage", key: "homepage", fallback: "Homepage" },
  { href: "/internal/config/notifications", key: "notifications", fallback: "Notifications" },
  { href: "/internal/config/security", key: "security", fallback: "Security" },
];

/** Resolve a label through the active language, falling back to English. */
export function pageLabel(page: PortalPage, t: Record<string, string>): string {
  return t[page.key] ?? page.fallback;
}

/**
 * The header breadcrumb after the "Calendra" root: one entry for a top-level
 * page, two where a page has a meaningful sub-level (a config section, a
 * business detail). Unknown routes return an empty array, and the header then
 * shows "Calendra" alone rather than a wrong crumb.
 */
export function internalBreadcrumb(
  pathname: string | null | undefined,
  t: Record<string, string>,
): string[] {
  if (!pathname) return [];

  const config = t.configuration ?? "Configuration";
  const businesses = t.businesses ?? "Businesses";

  // Config: always two levels, since /internal/config is the email templates page
  if (pathname === "/internal/config" || pathname.startsWith("/internal/config/")) {
    const section =
      INTERNAL_CONFIG_PAGES.find((p) => p.href !== "/internal/config" && pathname.startsWith(p.href)) ??
      INTERNAL_CONFIG_PAGES[0];
    return [config, pageLabel(section, t)];
  }

  if (pathname.startsWith("/internal/businesses/invite")) {
    return [businesses, t.inviteABusiness ?? "Invite a business"];
  }
  if (/^\/internal\/businesses\/[^/]+/.test(pathname)) {
    return [businesses, t.businessDetails ?? "Business details"];
  }
  // A registration is a pending business being reviewed — same branch of the tree
  if (pathname.startsWith("/internal/registrations")) {
    return [businesses, t.editBusinessTitle ?? "Registration"];
  }

  const page = INTERNAL_PAGES.find((p) => pathname === p.href || pathname.startsWith(`${p.href}/`));
  return page ? [pageLabel(page, t)] : [];
}

// ---------------------------------------------------------------------------
// The client portal's page map.
//
// Same shape as the internal one above, with groups, because the client nav is
// two levels deep: Dashboard and Schedule sit at the top, and the rest hang off
// My business / Finance / Configuration. The redesign keeps that tree — the
// designers worked from the live nav, so the routes already match the comps.
// → [[Design-Handoff-Admin-Surfaces]] §3
// ---------------------------------------------------------------------------

export interface PortalGroup {
  key: string;
  fallback: string;
  /** Marks the group active and auto-expands it. */
  prefixes: readonly string[];
  /** Where the group navigates when the sidebar is a rail with nowhere to expand. */
  href: string;
  pages: readonly PortalPage[];
}

/** Top-level client pages, outside any group, in sidebar order. */
export const CLIENT_PAGES: readonly PortalPage[] = [
  { href: "/client/dashboard", key: "dashboard", fallback: "Dashboard" },
  { href: "/client/schedule", key: "schedule", fallback: "Schedule" },
];

export const CLIENT_GROUPS: readonly PortalGroup[] = [
  {
    key: "myBusiness",
    fallback: "My business",
    prefixes: ["/client/business"],
    href: "/client/business/profile",
    pages: [
      { href: "/client/business/profile", key: "businessProfile", fallback: "Business profile" },
      { href: "/client/business/employees", key: "employees", fallback: "Employees" },
      { href: "/client/business/appointments", key: "listOfAppointments", fallback: "List of appointments" },
      { href: "/client/business/campaigns", key: "promotionalCampaigns", fallback: "Promotional campaigns" },
    ],
  },
  {
    key: "finance",
    fallback: "Finance",
    prefixes: ["/client/payouts", "/client/finance"],
    href: "/client/payouts",
    pages: [
      { href: "/client/payouts", key: "payouts", fallback: "Payouts" },
      { href: "/client/finance/billing", key: "billingAndSubscription", fallback: "Billing & Subscription" },
    ],
  },
  {
    key: "configuration",
    fallback: "Configuration",
    prefixes: ["/client/config"],
    href: "/client/config/availability",
    pages: [
      { href: "/client/config/availability", key: "availability", fallback: "Availability" },
      { href: "/client/config/services", key: "services", fallback: "Services" },
      { href: "/client/config/documents", key: "documents", fallback: "Documents" },
    ],
  },
];

/**
 * The client breadcrumb after the "Calendra" root: one entry for a top-level
 * page, two for a page inside a group. Unknown routes return an empty array,
 * so the header shows "Calendra" alone rather than a wrong crumb.
 */
export function clientBreadcrumb(
  pathname: string | null | undefined,
  t: Record<string, string>,
): string[] {
  if (!pathname) return [];

  for (const group of CLIENT_GROUPS) {
    if (!group.prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))) continue;
    // Longest href first, so /client/finance/billing is not shadowed by a
    // shorter sibling that happens to prefix it.
    const page = [...group.pages]
      .sort((a, b) => b.href.length - a.href.length)
      .find((p) => pathname === p.href || pathname.startsWith(`${p.href}/`));
    const groupLabel = t[group.key] ?? group.fallback;
    return page ? [groupLabel, pageLabel(page, t)] : [groupLabel];
  }

  const page = CLIENT_PAGES.find((p) => pathname === p.href || pathname.startsWith(`${p.href}/`));
  if (page) return [pageLabel(page, t)];

  // Shared across both portals, reachable from either sidebar's user card.
  if (pathname === "/profile" || pathname.startsWith("/profile/")) {
    return [t.profile ?? "Profile"];
  }
  return [];
}

/** The breadcrumb for whichever portal is rendering. */
export function portalBreadcrumb(
  portal: "internal" | "client",
  pathname: string | null | undefined,
  t: Record<string, string>,
): string[] {
  return portal === "internal" ? internalBreadcrumb(pathname, t) : clientBreadcrumb(pathname, t);
}
