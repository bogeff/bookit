import { describe, it, expect } from "vitest";
import {
  INTERNAL_CONFIG_PAGES,
  INTERNAL_PAGES,
  internalBreadcrumb,
  pageLabel,
} from "./portal-nav";

const t: Record<string, string> = {
  dashboard: "Dashboard",
  businesses: "Businesses",
  bookingsNav: "Bookings",
  subscriptions: "Subscriptions",
  payouts: "Payouts",
  configuration: "Configuration",
  emailTemplates: "Email templates",
  subscriptionModels: "Subscription models",
  homepage: "Homepage",
  notifications: "Notifications",
  security: "Security",
  inviteABusiness: "Invite a business",
  businessDetails: "Business details",
  editBusinessTitle: "Edit business",
};

describe("pageLabel", () => {
  it("reads the label from the active language", () => {
    expect(pageLabel({ href: "/x", key: "payouts", fallback: "Payouts!" }, t)).toBe("Payouts");
  });

  it("falls back when a language is missing the key", () => {
    expect(pageLabel({ href: "/x", key: "nope", fallback: "Fallback" }, t)).toBe("Fallback");
  });
});

describe("internalBreadcrumb", () => {
  it("returns nothing for a missing pathname", () => {
    expect(internalBreadcrumb(null, t)).toEqual([]);
    expect(internalBreadcrumb(undefined, t)).toEqual([]);
  });

  it("returns one crumb for each top-level page", () => {
    expect(internalBreadcrumb("/internal/dashboard", t)).toEqual(["Dashboard"]);
    expect(internalBreadcrumb("/internal/businesses", t)).toEqual(["Businesses"]);
    expect(internalBreadcrumb("/internal/appointments", t)).toEqual(["Bookings"]);
    expect(internalBreadcrumb("/internal/subscriptions", t)).toEqual(["Subscriptions"]);
    expect(internalBreadcrumb("/internal/payouts", t)).toEqual(["Payouts"]);
  });

  it("treats /internal/config as the email templates section", () => {
    expect(internalBreadcrumb("/internal/config", t)).toEqual(["Configuration", "Email templates"]);
  });

  it("names each config subsection", () => {
    expect(internalBreadcrumb("/internal/config/subscription-models", t)).toEqual([
      "Configuration",
      "Subscription models",
    ]);
    expect(internalBreadcrumb("/internal/config/homepage", t)).toEqual(["Configuration", "Homepage"]);
    expect(internalBreadcrumb("/internal/config/notifications", t)).toEqual(["Configuration", "Notifications"]);
    expect(internalBreadcrumb("/internal/config/security", t)).toEqual(["Configuration", "Security"]);
  });

  it("puts business subroutes under Businesses", () => {
    expect(internalBreadcrumb("/internal/businesses/invite", t)).toEqual(["Businesses", "Invite a business"]);
    expect(internalBreadcrumb("/internal/businesses/abc-123", t)).toEqual(["Businesses", "Business details"]);
    expect(internalBreadcrumb("/internal/registrations/abc-123", t)).toEqual(["Businesses", "Edit business"]);
  });

  it("returns nothing for a route outside the portal", () => {
    expect(internalBreadcrumb("/profile", t)).toEqual([]);
    expect(internalBreadcrumb("/client/dashboard", t)).toEqual([]);
    expect(internalBreadcrumb("/internally/secret", t)).toEqual([]);
  });

  it("falls back to English when the language lacks a key", () => {
    expect(internalBreadcrumb("/internal/payouts", {})).toEqual(["Payouts"]);
    expect(internalBreadcrumb("/internal/config/security", {})).toEqual(["Configuration", "Security"]);
  });

  it("covers every sidebar page, so no page shows a bare breadcrumb", () => {
    for (const page of INTERNAL_PAGES) {
      expect(internalBreadcrumb(page.href, t).length).toBeGreaterThan(0);
    }
    for (const page of INTERNAL_CONFIG_PAGES) {
      expect(internalBreadcrumb(page.href, t)).toHaveLength(2);
    }
  });
});
