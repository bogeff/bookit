import { prisma } from "../lib/prisma";
import { SMS_TEMPLATES, renderSmsTemplate, type SmsTemplateKey } from "@bookit/config";
import type { SupportedLocale, NotificationChannel } from "@bookit/types";

// ── SMS transport abstraction ────────────────────────────────────────────────

interface SmsTransport {
  send(to: string, message: string): Promise<void>;
}

class TwilioTransport implements SmsTransport {
  async send(to: string, message: string): Promise<void> {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM_NUMBER;

    if (!accountSid || !authToken || !from) {
      console.warn("[sms] Twilio not configured — message logged:", { to, message });
      return;
    }

    const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
    const body = new URLSearchParams({ To: to, From: from, Body: message });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Twilio error: ${res.status} ${err}`);
    }
  }
}

class CustomGatewayTransport implements SmsTransport {
  async send(to: string, message: string): Promise<void> {
    const url = process.env.SMS_GATEWAY_URL;
    const token = process.env.SMS_GATEWAY_TOKEN;

    if (!url) {
      console.warn("[sms] Custom gateway not configured — message logged:", { to, message });
      return;
    }

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ to, message }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`SMS gateway error: ${res.status} ${err}`);
    }
  }
}

function getTransport(): SmsTransport {
  const provider = process.env.SMS_PROVIDER ?? "twilio";
  return provider === "custom" ? new CustomGatewayTransport() : new TwilioTransport();
}

// ── Public API ───────────────────────────────────────────────────────────────

export async function sendSms(
  to: string,
  templateKey: SmsTemplateKey,
  vars: Record<string, string>,
  locale: SupportedLocale = "mk"
): Promise<boolean> {
  const template = SMS_TEMPLATES[locale]?.[templateKey];
  if (!template) {
    console.error(`[sms] Template not found: ${templateKey} / ${locale}`);
    return false;
  }

  const message = renderSmsTemplate(template, vars);

  let status: "sent" | "failed" = "failed";
  let error: string | null = null;

  try {
    await getTransport().send(to, message);
    status = "sent";
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
    console.error(`[sms] Failed to send to ${to}:`, error);
  }

  // Log every attempt — the template key and the outcome, never the content.
  //
  // This used to write `payload: { message, vars }`, which turned the table
  // into a plaintext credential store. `vars.code` is the OTP that
  // `otp.service.ts` bcrypt-hashes into `OtpCode.codeHash` two lines earlier,
  // and BOOKING_CONFIRMED and BOOKING_REMINDER both carry `bookingToken` — the
  // customer's self-cancel credential — in their rendered text. `recipient` is
  // indexed, so a single read of this table yielded live OTP codes and live
  // cancel tokens, keyed on phone number. OTP is the authentication mechanism
  // for the public booking flow, so that was booking takeover.
  //
  // Nothing ever read the column. A delivery audit needs to answer "did we try,
  // to whom, with which template, and did it work", and these five fields do
  // that. `message` stays in memory for the transport and is never persisted.
  // → FIX-37. The existing rows still have to be purged (template-scoped:
  // OTP_VERIFY, BOOKING_CONFIRMED, BOOKING_REMINDER), which needs a reachable
  // database. Hashing or dropping `recipient` is ADR-0011's registry, not this.
  await prisma.notificationLog.create({
    data: {
      channel: "sms",
      recipient: to,
      template: templateKey,
      status,
      error,
    },
  }).catch((logErr: unknown) => {
    console.error("[sms] Failed to log notification:", logErr);
  });

  return status === "sent";
}
