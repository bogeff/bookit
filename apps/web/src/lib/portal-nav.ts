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
