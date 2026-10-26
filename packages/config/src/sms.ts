import type { SupportedLocale } from "@bookit/types";

export type SmsTemplateKey =
  | "OTP_VERIFY"
  | "BOOKING_CONFIRMED"
  | "BOOKING_RESCHEDULED"
  | "BOOKING_CANCELLED_BY_BUSINESS"
  | "BOOKING_CANCELLED_BY_CUSTOMER"
  | "BOOKING_REMINDER"
  | "PAYOUT_CONFIRMED"
  | "CUSTOMER_BANNED";

type Templates = Record<SmsTemplateKey, string>;

export const SMS_TEMPLATES: Record<SupportedLocale, Templates> = {
  mk: {
    OTP_VERIFY:
      "Вашиот код за потврда на Calendra е: {{code}}. Важи {{ttl}} минути.",
    BOOKING_CONFIRMED:
      "Резервацијата е потврдена! {{serviceName}} на {{date}} во {{time}} кај {{businessName}}. Код: {{bookingToken}}",
    BOOKING_RESCHEDULED:
      "Вашата резервација за {{serviceName}} кај {{businessName}} е преместена на {{date}} во {{time}}. Контактирајте не ако не ви одговара.",
    BOOKING_CANCELLED_BY_BUSINESS:
      "Вашата резервација за {{serviceName}} на {{date}} кај {{businessName}} е откажана. Контактирајте не за повеќе информации.",
    BOOKING_CANCELLED_BY_CUSTOMER:
      "Резервацијата за {{serviceName}} на {{date}} кај {{businessName}} е успешно откажана.",
    BOOKING_REMINDER:
      "Потсетување: {{serviceName}} утре во {{time}} кај {{businessName}}. За откажување: {{cancelUrl}}",
    PAYOUT_CONFIRMED:
      "Исплатата од {{amount}} МКД за {{businessName}} е потврдена.",
    CUSTOMER_BANNED:
      "Вашиот профил на Calendra е суспендиран. Контактирајте не за повеќе информации.",
  },
  en: {
    OTP_VERIFY:
      "Your Calendra verification code is: {{code}}. Valid for {{ttl}} minutes.",
    BOOKING_CONFIRMED:
      "Booking confirmed! {{serviceName}} on {{date}} at {{time}} at {{businessName}}. Code: {{bookingToken}}",
    BOOKING_RESCHEDULED:
      "Your booking for {{serviceName}} at {{businessName}} has been moved to {{date}} at {{time}}. Contact us if this does not suit you.",
    BOOKING_CANCELLED_BY_BUSINESS:
      "Your booking for {{serviceName}} on {{date}} at {{businessName}} has been cancelled. Contact us for more info.",
    BOOKING_CANCELLED_BY_CUSTOMER:
      "Your booking for {{serviceName}} on {{date}} at {{businessName}} has been successfully cancelled.",
    BOOKING_REMINDER:
      "Reminder: {{serviceName}} tomorrow at {{time}} at {{businessName}}. To cancel: {{cancelUrl}}",
    PAYOUT_CONFIRMED:
      "Payout of {{amount}} MKD for {{businessName}} has been confirmed.",
    CUSTOMER_BANNED:
      "Your Calendra account has been suspended. Contact us for more information.",
  },
  sq: {
    OTP_VERIFY:
      "Kodi juaj i verifikimit Calendra është: {{code}}. Vlen për {{ttl}} minuta.",
    BOOKING_CONFIRMED:
      "Rezervimi u konfirmua! {{serviceName}} më {{date}} në {{time}} te {{businessName}}. Kodi: {{bookingToken}}",
    BOOKING_RESCHEDULED:
      "Rezervimi juaj për {{serviceName}} te {{businessName}} është zhvendosur më {{date}} në {{time}}. Kontaktoni ne nëse nuk ju përshtatet.",
    BOOKING_CANCELLED_BY_BUSINESS:
      "Rezervimi juaj për {{serviceName}} më {{date}} te {{businessName}} u anulua. Kontaktoni ne për më shumë informacion.",
    BOOKING_CANCELLED_BY_CUSTOMER:
      "Rezervimi juaj për {{serviceName}} më {{date}} te {{businessName}} u anulua me sukses.",
    BOOKING_REMINDER:
      "Kujtesë: {{serviceName}} nesër në {{time}} te {{businessName}}. Për anulim: {{cancelUrl}}",
    PAYOUT_CONFIRMED:
      "Pagesa prej {{amount}} MKD për {{businessName}} u konfirmua.",
    CUSTOMER_BANNED:
      "Llogaria juaj Calendra është pezulluar. Kontaktoni ne për më shumë informacion.",
  },
};

export function renderSmsTemplate(
  template: string,
  vars: Record<string, string>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? `{{${key}}}`);
}
