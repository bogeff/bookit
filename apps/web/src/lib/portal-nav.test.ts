import { describe, it, expect } from "vitest";
import {
  CLIENT_GROUPS,
  CLIENT_PAGES,
  INTERNAL_CONFIG_PAGES,
  INTERNAL_PAGES,
  clientBreadcrumb,
  internalBreadcrumb,
  pageLabel,
  portalBreadcrumb,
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

describe("clientBreadcrumb", () => {
  const t: Record<string, string> = {
    dashboard: "Контролна табла",
    schedule: "Распоред",
    myBusiness: "Мој бизнис",
    businessProfile: "Профил на бизнис",
    employees: "Вработени",
    listOfAppointments: "Листа на термини",
    promotionalCampaigns: "Промотивни кампањи",
    finance: "Финансии",
    payouts: "Исплати",
    billingAndSubscription: "Наплата и претплата",
    configuration: "Конфигурација",
    availability: "Достапност",
    services: "Услуги",
    documents: "Документи",
    profile: "Профил",
  };

  it("gives one crumb for a top-level page", () => {
    expect(clientBreadcrumb("/client/dashboard", t)).toEqual(["Контролна табла"]);
    expect(clientBreadcrumb("/client/schedule", t)).toEqual(["Распоред"]);
  });

  it("gives group then page inside a group", () => {
    expect(clientBreadcrumb("/client/business/employees", t)).toEqual([
      "Мој бизнис",
      "Вработени",
    ]);
    expect(clientBreadcrumb("/client/config/services", t)).toEqual([
      "Конфигурација",
      "Услуги",
    ]);
  });

  it("handles a group whose pages span two prefixes", () => {
    // Finance covers /client/payouts and /client/finance/*
    expect(clientBreadcrumb("/client/payouts", t)).toEqual(["Финансии", "Исплати"]);
    expect(clientBreadcrumb("/client/finance/billing", t)).toEqual([
      "Финансии",
      "Наплата и претплата",
    ]);
  });

  it("keeps the group crumb on a child route", () => {
    expect(clientBreadcrumb("/client/business/employees/abc-123", t)).toEqual([
      "Мој бизнис",
      "Вработени",
    ]);
  });

  it("falls back to the group alone for an unknown page inside it", () => {
    expect(clientBreadcrumb("/client/config/nonsense", t)).toEqual(["Конфигурација"]);
  });

  it("names the shared profile page, reachable from either portal", () => {
    expect(clientBreadcrumb("/profile", t)).toEqual(["Профил"]);
  });

  it("returns nothing for an unknown route, so the header shows Calendra alone", () => {
    expect(clientBreadcrumb("/client/nonsense", t)).toEqual([]);
    expect(clientBreadcrumb(null, t)).toEqual([]);
    expect(clientBreadcrumb(undefined, t)).toEqual([]);
  });

  it("falls back to English when a key is missing", () => {
    expect(clientBreadcrumb("/client/business/profile", {})).toEqual([
      "My business",
      "Business profile",
    ]);
  });

  it("does not match a route that merely starts with the same letters", () => {
    expect(clientBreadcrumb("/client/schedules-archive", t)).toEqual([]);
  });
});

describe("portalBreadcrumb", () => {
  it("routes each portal to its own map", () => {
    const t: Record<string, string> = { dashboard: "Dash", businesses: "Biz" };
    expect(portalBreadcrumb("internal", "/internal/businesses", t)).toEqual(["Biz"]);
    expect(portalBreadcrumb("client", "/client/dashboard", t)).toEqual(["Dash"]);
  });

  it("does not leak one portal's routes into the other", () => {
    const t: Record<string, string> = {};
    expect(portalBreadcrumb("client", "/internal/businesses", t)).toEqual([]);
    expect(portalBreadcrumb("internal", "/client/dashboard", t)).toEqual([]);
  });
});

describe("the client nav tree", () => {
  const allPages = [...CLIENT_PAGES, ...CLIENT_GROUPS.flatMap((g) => g.pages)];

  it("has no duplicate hrefs", () => {
    const hrefs = allPages.map((p) => p.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("keeps every page under /client", () => {
    for (const page of allPages) expect(page.href.startsWith("/client/")).toBe(true);
  });

  it("points each collapsed group at one of its own pages", () => {
    // A rail has nowhere to expand, so the group navigates instead — it must
    // land on a page that belongs to it.
    for (const group of CLIENT_GROUPS) {
      expect(group.pages.map((p) => p.href)).toContain(group.href);
    }
  });

  it("covers every group page with one of the group's prefixes", () => {
    for (const group of CLIENT_GROUPS) {
      for (const page of group.pages) {
        expect(group.prefixes.some((pre) => page.href.startsWith(pre))).toBe(true);
      }
    }
  });

  it("gives every page a non-empty English fallback", () => {
    for (const page of allPages) expect(page.fallback.length).toBeGreaterThan(0);
  });
});
