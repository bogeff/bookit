import { describe, it, expect } from "vitest";
import {
  renderNotificationMessage,
  renderCategoryLabel,
  renderTimeAgo,
  interpolate,
} from "./notification-i18n";

const T = {
  notifOnboardingComplete: "{businessName} has completed onboarding.",
  notifOnboardingReminder: "Welcome {businessName}! Please complete setup.",
  notifRegistration: "New: {businessName} ({ownerName})",
  notifOnboardingSlaBreach: "{businessName} late — call {phone}.",
  notifCatRegistration: "New Registration",
  notifCatOnboardingReminder: "Onboarding",
  notifCatOnboardingComplete: "Onboarding Done",
  notifCatOnboardingSlaBreach: "SLA Breach",
  notifCatAdminMessage: "Message",
  timeJustNow: "just now",
  timeMinutesAgo: "{n}m ago",
  timeHoursAgo: "{n}h ago",
  timeDaysAgo: "{n}d ago",
};

const T_MK = {
  notifOnboardingComplete: "{businessName} го заврши почетното подесување.",
  notifCatOnboardingComplete: "Завршено подесување",
  timeJustNow: "токму сега",
  timeMinutesAgo: "пред {n} мин",
  timeHoursAgo: "пред {n} ч",
  timeDaysAgo: "пред {n} д",
};

// ─── interpolate ──────────────────────────────────────────────────────────────

describe("interpolate", () => {
  it("returns the template unchanged when params is undefined", () => {
    expect(interpolate("hello {name}")).toBe("hello {name}");
  });

  it("substitutes named placeholders", () => {
    expect(interpolate("hi {name}", { name: "Ana" })).toBe("hi Ana");
  });

  it("substitutes multiple placeholders", () => {
    expect(interpolate("{a} + {b} = {c}", { a: 1, b: 2, c: 3 })).toBe("1 + 2 = 3");
  });

  it("leaves unknown placeholders intact", () => {
    expect(interpolate("hi {name}, {missing}", { name: "Ana" })).toBe("hi Ana, {missing}");
  });

  it("treats null params as missing (placeholder preserved)", () => {
    expect(interpolate("hi {name}", { name: null })).toBe("hi {name}");
  });

  it("coerces non-string values to string", () => {
    expect(interpolate("{n}", { n: 42 })).toBe("42");
  });
});

// ─── renderNotificationMessage ────────────────────────────────────────────────

describe("renderNotificationMessage", () => {
  it("translates and interpolates when messageKey + params are present", () => {
    const n = {
      message: "Salon Marta has completed their onboarding setup.",
      messageKey: "notifOnboardingComplete",
      messageParams: { businessName: "Salon Marta" },
    };
    expect(renderNotificationMessage(n, T)).toBe("Salon Marta has completed onboarding.");
  });

  it("falls back to the literal message when messageKey is missing (admin-typed)", () => {
    const n = { message: "Custom admin text" };
    expect(renderNotificationMessage(n, T)).toBe("Custom admin text");
  });

  it("falls back to the literal message when messageKey is null", () => {
    const n = { message: "Custom admin text", messageKey: null };
    expect(renderNotificationMessage(n, T)).toBe("Custom admin text");
  });

  it("falls back to the literal message when the key is missing from translations", () => {
    const n = {
      message: "English fallback text",
      messageKey: "unknownKey",
      messageParams: { x: "y" },
    };
    expect(renderNotificationMessage(n, T)).toBe("English fallback text");
  });

  it("falls back when messageParams is null (treats template as-is)", () => {
    const n = {
      message: "fallback",
      messageKey: "notifOnboardingComplete",
      messageParams: null,
    };
    // Translation found, but no params → placeholder preserved
    expect(renderNotificationMessage(n, T)).toBe("{businessName} has completed onboarding.");
  });

  it("renders the same notification differently in each language", () => {
    const n = {
      message: "Salon Marta has completed their onboarding setup.",
      messageKey: "notifOnboardingComplete",
      messageParams: { businessName: "Salon Marta" },
    };
    expect(renderNotificationMessage(n, T)).toBe("Salon Marta has completed onboarding.");
    expect(renderNotificationMessage(n, T_MK)).toBe("Salon Marta го заврши почетното подесување.");
  });

  it("handles multi-param interpolation (registration template)", () => {
    const n = {
      message: "fallback",
      messageKey: "notifRegistration",
      messageParams: { businessName: "Acme", ownerName: "John Doe" },
    };
    expect(renderNotificationMessage(n, T)).toBe("New: Acme (John Doe)");
  });
});

// ─── renderCategoryLabel ──────────────────────────────────────────────────────

describe("renderCategoryLabel", () => {
  it.each([
    ["REGISTRATION", "New Registration"],
    ["ONBOARDING_REMINDER", "Onboarding"],
    ["ONBOARDING_COMPLETE", "Onboarding Done"],
    ["ONBOARDING_SLA_BREACH", "SLA Breach"],
    ["ADMIN_MESSAGE", "Message"],
  ])("translates %s to %s", (cat, label) => {
    expect(renderCategoryLabel(cat, T)).toBe(label);
  });

  it("falls back to the raw category for unknown values", () => {
    expect(renderCategoryLabel("UNKNOWN_CATEGORY", T)).toBe("UNKNOWN_CATEGORY");
  });

  it("falls back to the raw category when the translation key is missing", () => {
    expect(renderCategoryLabel("REGISTRATION", {})).toBe("REGISTRATION");
  });

  it("uses Macedonian labels when given the mk dict", () => {
    expect(renderCategoryLabel("ONBOARDING_COMPLETE", T_MK)).toBe("Завршено подесување");
  });
});

// ─── renderTimeAgo ────────────────────────────────────────────────────────────

describe("renderTimeAgo", () => {
  it("renders 'just now' for very recent timestamps", () => {
    const recent = new Date(Date.now() - 5_000).toISOString();
    expect(renderTimeAgo(recent, T)).toBe("just now");
  });

  it("renders minutes for sub-hour ranges", () => {
    const fifteenMin = new Date(Date.now() - 15 * 60_000).toISOString();
    expect(renderTimeAgo(fifteenMin, T)).toBe("15m ago");
  });

  it("renders hours for sub-day ranges", () => {
    const threeHours = new Date(Date.now() - 3 * 60 * 60_000).toISOString();
    expect(renderTimeAgo(threeHours, T)).toBe("3h ago");
  });

  it("renders days for older timestamps", () => {
    const fiveDays = new Date(Date.now() - 5 * 24 * 60 * 60_000).toISOString();
    expect(renderTimeAgo(fiveDays, T)).toBe("5d ago");
  });

  it("respects the active language (Macedonian)", () => {
    const fifteenMin = new Date(Date.now() - 15 * 60_000).toISOString();
    expect(renderTimeAgo(fifteenMin, T_MK)).toBe("пред 15 мин");
    const recent = new Date(Date.now() - 5_000).toISOString();
    expect(renderTimeAgo(recent, T_MK)).toBe("токму сега");
  });

  it("falls back to English defaults when keys are absent", () => {
    const fifteenMin = new Date(Date.now() - 15 * 60_000).toISOString();
    expect(renderTimeAgo(fifteenMin, {})).toBe("15m ago");
  });
});
