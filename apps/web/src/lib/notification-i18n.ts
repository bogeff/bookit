/**
 * Render a notification's message in the active language.
 *
 * Strategy:
 *  1. If a `messageKey` is set AND the translations dict has it → use the
 *     translation and interpolate `messageParams` into `{placeholder}` tokens.
 *  2. Otherwise fall back to the literal `message` field. This handles
 *     admin-typed messages (free text) and any legacy rows from before the
 *     i18n migration.
 *
 * The interpolation tokens use `{name}` syntax to match what the translator
 * strings declare in LanguageContext.tsx.
 */
export interface TranslatableNotification {
  message: string;
  messageKey?: string | null;
  messageParams?: Record<string, unknown> | null;
}

export type NotificationTranslations = Record<string, string>;

export function renderNotificationMessage(
  notif: TranslatableNotification,
  t: NotificationTranslations,
): string {
  const key = notif.messageKey ?? undefined;
  if (key && typeof t[key] === "string") {
    return interpolate(t[key], notif.messageParams ?? undefined);
  }

  // ── Fallback pattern-matching for legacy DB rows that predate messageKey ──
  // These rows store the English text directly; we detect the pattern and
  // translate them on-the-fly so they render correctly in all languages.
  const msg = notif.message;

  // "BusinessName has completed their onboarding setup."
  const completeMatch = msg.match(/^(.+) has completed their onboarding setup\.$/);
  if (completeMatch && typeof t["notifOnboardingComplete"] === "string") {
    return interpolate(t["notifOnboardingComplete"], { businessName: completeMatch[1] });
  }

  // "BusinessName has not completed onboarding within 48 hours. Contact them at PHONE."
  const slaMatch = msg.match(/^(.+) has not completed onboarding within 48 hours\. Contact them at (.+)\.$/);
  if (slaMatch && typeof t["notifOnboardingSlaBreach"] === "string") {
    return interpolate(t["notifOnboardingSlaBreach"], { businessName: slaMatch[1], phone: slaMatch[2] });
  }

  // "Welcome to Calendra! Please complete your onboarding setup …"
  if (msg.startsWith("Welcome to Calendra!") && typeof t["notifOnboardingReminder"] === "string") {
    return t["notifOnboardingReminder"];
  }

  return notif.message;
}

export function interpolate(template: string, params?: Record<string, unknown>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const v = params[name];
    return v == null ? match : String(v);
  });
}

/** Category badge label from a translation dict. */
export function renderCategoryLabel(
  category: string,
  t: NotificationTranslations,
): string {
  const keyMap: Record<string, string> = {
    REGISTRATION: "notifCatRegistration",
    ONBOARDING_REMINDER: "notifCatOnboardingReminder",
    ONBOARDING_COMPLETE: "notifCatOnboardingComplete",
    ONBOARDING_SLA_BREACH: "notifCatOnboardingSlaBreach",
    ADMIN_MESSAGE: "notifCatAdminMessage",
  };
  const tKey = keyMap[category];
  return (tKey && t[tKey]) || category;
}

/** "5m ago" / "just now" — localized via the provided dict. */
export function renderTimeAgo(isoDate: string, t: NotificationTranslations): string {
  const seconds = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
  if (seconds < 60) return t.timeJustNow ?? "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return interpolate(t.timeMinutesAgo ?? "{n}m ago", { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return interpolate(t.timeHoursAgo ?? "{n}h ago", { n: hours });
  const days = Math.floor(hours / 24);
  return interpolate(t.timeDaysAgo ?? "{n}d ago", { n: days });
}
