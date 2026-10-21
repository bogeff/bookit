/**
 * Localised date names for the booking flow.
 *
 * Macedonian and Albanian month and weekday names are spelled out here rather
 * than taken from `Intl`: `toLocaleDateString("mk-MK", …)` depends on the ICU
 * data shipped with the runtime, and Node builds without full-icu fall back to
 * English, which would silently render the wrong language on the server.
 *
 * Before the redesign these tables existed three times over — in `SlotPicker`,
 * in `ConfirmBooking` and in the confirm page — and had already drifted (the
 * confirm page used `Intl` while the other two used hand-written arrays).
 */

export type Lang = "mk" | "en" | "sq";

export const MONTH_NAMES: Record<Lang, string[]> = {
  mk: ["Јануари", "Февруари", "Март", "Април", "Мај", "Јуни", "Јули", "Август", "Септември", "Октомври", "Ноември", "Декември"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  sq: ["Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor", "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"],
};

/** Sunday-first, to index directly by `Date.getDay()`. */
export const WEEKDAY_NAMES: Record<Lang, string[]> = {
  mk: ["Недела", "Понеделник", "Вторник", "Среда", "Четврток", "Петок", "Сабота"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  sq: ["E diel", "E hënë", "E martë", "E mërkurë", "E enjte", "E premte", "E shtunë"],
};

function table<T>(map: Record<Lang, T>, lang: string): T {
  return map[lang as Lang] ?? map.en;
}

export const monthNames = (lang: string) => table(MONTH_NAMES, lang);

/** "Понеделник, 18 Мај" — the weekday and date of an appointment. */
export function formatLongDate(iso: string | Date, lang: string): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (isNaN(d.getTime())) return "";
  return `${table(WEEKDAY_NAMES, lang)[d.getDay()]}, ${d.getDate()} ${table(MONTH_NAMES, lang)[d.getMonth()]}`;
}

/**
 * "14:30" in the business's timezone. Every time a customer sees belongs to
 * Europe/Skopje, never to the device's own zone — a customer booking from
 * abroad must still read the salon's clock.
 */
export function formatSkopjeTime(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Europe/Skopje",
  }).format(d);
}
