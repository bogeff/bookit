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

  // Log every attempt
  await prisma.notificationLog.create({
    data: {
      channel: "sms",
      recipient: to,
      template: templateKey,
      payload: { message, vars } as object,
      status,
      error,
    },
  }).catch((logErr: unknown) => {
    console.error("[sms] Failed to log notification:", logErr);
  });

  return status === "sent";
}
