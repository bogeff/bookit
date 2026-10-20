import nodemailer from "nodemailer";
import { webBaseUrl } from "../lib/cors";

// ── Transport ─────────────────────────────────────────────────────────────────
// Reads SMTP credentials from env. If SMTP_USER / SMTP_PASS are not set the
// service logs a warning and skips sending so the API never crashes at startup.

const SMTP_HOST = process.env.SMTP_HOST ?? "smtp.gmail.com";
const SMTP_PORT = parseInt(process.env.SMTP_PORT ?? "587", 10);
const SMTP_SECURE = process.env.SMTP_SECURE === "true";
const SMTP_USER = process.env.SMTP_USER ?? "";
const SMTP_PASS = process.env.SMTP_PASS ?? "";
const SMTP_FROM = process.env.SMTP_FROM ?? `Calendra <${SMTP_USER}>`;

// No fallback. This used to default to a personal address, so an unset env var
// silently routed every registration alert to one individual instead of a role
// account — and nobody could tell from the logs. → FIX-02
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "";

const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: SMTP_PORT,
  secure: SMTP_SECURE,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
});

function emailEnabled(): boolean {
  if (!SMTP_USER || !SMTP_PASS) {
    console.warn("[email] SMTP_USER / SMTP_PASS not configured — skipping email send.");
    return false;
  }
  return true;
}

// ── Templates ─────────────────────────────────────────────────────────────────

// Every template interpolates into HTML. Values that originate from a user
// (a name, a URL carrying a token) go through this first.
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function baseLayout(bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Calendra</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
        <!-- Header -->
        <tr>
          <td style="background:#E80819;border-radius:12px 12px 0 0;padding:24px 32px;">
            <span style="font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.5px;">Calendra</span>
          </td>
        </tr>
        <!-- Body -->
        <tr>
          <td style="background:#ffffff;padding:32px;border-radius:0 0 12px 12px;">
            ${bodyHtml}
          </td>
        </tr>
        <!-- Footer -->
        <tr>
          <td style="padding:20px 0;text-align:center;font-size:12px;color:#9ca3af;">
            © ${new Date().getFullYear()} Calendra. Сите права се задржани.
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// ── Sent to the business owner upon successful registration ───────────────────
export async function sendRegistrationConfirmation(data: {
  firstName: string;
  email: string;
  businessName: string;
}): Promise<void> {
  if (!emailEnabled()) return;

  const html = baseLayout(`
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;">
      Апликацијата е примена!
    </h2>
    <p style="margin:0 0 16px;font-size:15px;color:#6b7280;line-height:1.6;">
      Здраво, <strong style="color:#111827;">${data.firstName}</strong>!
    </p>
    <p style="margin:0 0 16px;font-size:15px;color:#374151;line-height:1.6;">
      Ја примивме вашата апликација за регистрација на бизнисот
      <strong style="color:#E80819;">${data.businessName}</strong>.
      Нашиот тим ќе ја разгледа и ќе го активира вашиот профил во рок
      од <strong>48 часа</strong>.
    </p>
    <p style="margin:0 0 24px;font-size:15px;color:#374151;line-height:1.6;">
      Your application for <strong>${data.businessName}</strong> has been received.
      Our team will review and activate your profile within <strong>48 hours</strong>.
    </p>
    <table cellpadding="0" cellspacing="0">
      <tr>
        <td style="background:#E80819;border-radius:10px;padding:12px 24px;">
          <a href="https://calendra.mk" style="color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">
            Посетете ја Calendra →
          </a>
        </td>
      </tr>
    </table>
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:28px 0;" />
    <p style="margin:0;font-size:12px;color:#9ca3af;line-height:1.5;">
      Доколку не сте поднеле оваа апликација, игнорирајте го овој е-маил.<br/>
      If you did not submit this application, please ignore this email.
    </p>
  `);

  await transporter.sendMail({
    from: SMTP_FROM,
    to: data.email,
    subject: `Calendra — Апликацијата е примена / Application received`,
    html,
  });
}

// ── Sent to the admin when a new registration needs approval ──────────────────
export async function sendAdminRegistrationAlert(data: {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  businessName: string;
  city?: string | null;
  ebms?: string | null;
  edbs?: string | null;
  businessId: string;
}): Promise<void> {
  if (!emailEnabled()) return;
  if (!ADMIN_EMAIL) {
    console.warn(
      `[email] ADMIN_EMAIL is not set — no registration alert sent for "${data.businessName}" (${data.businessId}). Set ADMIN_EMAIL to a role account.`
    );
    return;
  }

  const row = (label: string, value: string | null | undefined) =>
    value
      ? `<tr>
          <td style="padding:6px 12px 6px 0;font-size:14px;color:#6b7280;white-space:nowrap;">${label}</td>
          <td style="padding:6px 0;font-size:14px;color:#111827;font-weight:500;">${value}</td>
        </tr>`
      : "";

  const html = baseLayout(`
    <h2 style="margin:0 0 4px;font-size:20px;font-weight:700;color:#111827;">
      🔔 Нова регистрација на бизнис
    </h2>
    <p style="margin:0 0 24px;font-size:14px;color:#6b7280;">Потребно одобрување — New business pending approval</p>

    <table cellpadding="0" cellspacing="0" width="100%">
      ${row("Сопственик / Owner", `${data.firstName} ${data.lastName}`)}
      ${row("Е-пошта / Email", data.email)}
      ${row("Телефон / Phone", data.phone)}
      ${row("Бизнис / Business", data.businessName)}
      ${row("Град / City", data.city)}
      ${row("ЕМБС / EBMS", data.ebms)}
      ${row("ЕДБ / EDBS", data.edbs)}
      ${row("Business ID", data.businessId)}
    </table>

    <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />

    <table cellpadding="0" cellspacing="0">
      <tr>
        <td style="background:#E80819;border-radius:10px;padding:12px 24px;">
          <a href="https://calendra.mk/internal/dashboard" style="color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">
            Одобри во AdminPanel →
          </a>
        </td>
      </tr>
    </table>
  `);

  await transporter.sendMail({
    from: SMTP_FROM,
    to: ADMIN_EMAIL,
    subject: `Calendra — Нова регистрација: ${data.businessName}`,
    html,
  });
}

// ── Password reset ────────────────────────────────────────────────────────────
// The link carries the raw token; it is the credential, so the email is the
// only place it ever exists outside the user's browser. → FIX-16
export async function sendPasswordResetEmail(data: {
  to: string;
  firstName: string;
  token: string;
  ttlMinutes: number;
}): Promise<void> {
  if (!emailEnabled()) return;

  const resetUrl = `${webBaseUrl()}/reset-password?token=${encodeURIComponent(data.token)}`;

  const html = baseLayout(`
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;">
      Ресетирање на лозинка
    </h2>
    <p style="margin:0 0 16px;font-size:15px;color:#6b7280;line-height:1.6;">
      Здраво, <strong style="color:#111827;">${escapeHtml(data.firstName)}</strong>!
    </p>
    <p style="margin:0 0 16px;font-size:15px;color:#374151;line-height:1.6;">
      Примивме барање за ресетирање на лозинката на вашата Calendra сметка.
      Кликнете на копчето подолу за да поставите нова лозинка.
    </p>

    <table cellpadding="0" cellspacing="0" style="margin:24px 0;">
      <tr>
        <td style="background:#E80819;border-radius:10px;padding:12px 24px;">
          <a href="${resetUrl}" style="color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;">
            Постави нова лозинка →
          </a>
        </td>
      </tr>
    </table>

    <p style="margin:0 0 16px;font-size:13px;color:#6b7280;line-height:1.6;">
      Линкот важи ${data.ttlMinutes} минути и може да се искористи само еднаш.
    </p>
    <p style="margin:0 0 16px;font-size:13px;color:#6b7280;line-height:1.6;">
      Ако не сте го побарале ова, игнорирајте ја пораката — вашата лозинка
      останува непроменета.
    </p>

    <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />

    <p style="margin:0;font-size:12px;color:#9ca3af;line-height:1.6;word-break:break-all;">
      Ако копчето не работи, копирајте ја оваа адреса во прелистувачот:<br />
      ${escapeHtml(resetUrl)}
    </p>
  `);

  await transporter.sendMail({
    from: SMTP_FROM,
    to: data.to,
    subject: "Calendra — Ресетирање на лозинка",
    html,
  });
}
