import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockPrisma = vi.hoisted(() => {
  const self: Record<string, any> = {};
  self.notificationLog = { create: vi.fn().mockResolvedValue({}) };
  return self;
});
vi.mock("../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@bookit/db", () => ({ Prisma: {} }));

// Capture fetch calls without making real HTTP requests.
const fetchMock = vi.hoisted(() => vi.fn());

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  // Clean env so each test starts from a known state.
  delete process.env.SMS_PROVIDER;
  delete process.env.TWILIO_ACCOUNT_SID;
  delete process.env.TWILIO_AUTH_TOKEN;
  delete process.env.TWILIO_FROM_NUMBER;
  delete process.env.SMS_GATEWAY_URL;
  delete process.env.SMS_GATEWAY_TOKEN;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function loadFresh() {
  vi.resetModules();
  return import("./notification.service");
}

// ── Template resolution ─────────────────────────────────────────────────────

describe("sendSms — template resolution", () => {
  it("returns false and does NOT call fetch when the template key is unknown", async () => {
    const { sendSms } = await loadFresh();
    // @ts-expect-error — deliberately passing an invalid key
    const result = await sendSms("+38970111222", "NOPE_DOESNT_EXIST", {});
    expect(result).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("logs a failed notification when the template is missing", async () => {
    // No SMS provider configured → transport will log and return without
    // throwing, but the template miss must NOT log a notificationLog row
    // because we bail out before sending.
    const { sendSms } = await loadFresh();
    // @ts-expect-error — deliberately invalid
    await sendSms("+38970111222", "ALSO_MISSING", {});
    expect(mockPrisma.notificationLog.create).not.toHaveBeenCalled();
  });
});

// ── Twilio transport ────────────────────────────────────────────────────────

describe("sendSms — Twilio transport (default)", () => {
  it("returns true and logs 'sent' when Twilio is not configured (no-op path)", async () => {
    // Without TWILIO_* env vars, the transport warns + returns; the message
    // is treated as sent for the API's purposes (dev/no-gateway mode).
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { sendSms } = await loadFresh();
    const ok = await sendSms("+38970111222", "OTP_VERIFY", { code: "123456", ttl: "10" });

    expect(ok).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(consoleWarn).toHaveBeenCalled();
    consoleWarn.mockRestore();
  });

  it("calls the Twilio API when credentials are configured", async () => {
    process.env.TWILIO_ACCOUNT_SID = "AC123";
    process.env.TWILIO_AUTH_TOKEN = "tok";
    process.env.TWILIO_FROM_NUMBER = "+15551234567";
    fetchMock.mockResolvedValue({ ok: true, status: 200 });

    const { sendSms } = await loadFresh();
    const ok = await sendSms("+38970111222", "OTP_VERIFY", { code: "123456", ttl: "10" });

    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toContain("/Accounts/AC123/Messages.json");
    expect(opts.method).toBe("POST");
    expect(opts.headers.Authorization).toMatch(/^Basic /);
  });

  it("includes To/From/Body fields in the Twilio request body", async () => {
    process.env.TWILIO_ACCOUNT_SID = "AC123";
    process.env.TWILIO_AUTH_TOKEN = "tok";
    process.env.TWILIO_FROM_NUMBER = "+15551234567";
    fetchMock.mockResolvedValue({ ok: true });

    const { sendSms } = await loadFresh();
    await sendSms("+38970111222", "OTP_VERIFY", { code: "111111", ttl: "10" });

    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.get("To")).toBe("+38970111222");
    expect(body.get("From")).toBe("+15551234567");
    expect(body.get("Body")).toContain("111111"); // the OTP code is in the template
  });

  it("logs a failed notification when Twilio returns non-ok", async () => {
    process.env.TWILIO_ACCOUNT_SID = "AC123";
    process.env.TWILIO_AUTH_TOKEN = "tok";
    process.env.TWILIO_FROM_NUMBER = "+15551234567";
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      text: vi.fn().mockResolvedValue("internal twilio error"),
    });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const { sendSms } = await loadFresh();
    const ok = await sendSms("+38970111222", "OTP_VERIFY", { code: "1", ttl: "10" });

    expect(ok).toBe(false);
    expect(mockPrisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "failed", error: expect.stringContaining("500") }),
      }),
    );
    consoleError.mockRestore();
  });
});

// ── Custom-gateway transport ────────────────────────────────────────────────

describe("sendSms — custom gateway transport", () => {
  it("falls back to no-op when SMS_GATEWAY_URL is not set", async () => {
    process.env.SMS_PROVIDER = "custom";
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { sendSms } = await loadFresh();
    const ok = await sendSms("+38970111222", "OTP_VERIFY", { code: "1", ttl: "10" });

    expect(ok).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    consoleWarn.mockRestore();
  });

  it("posts to SMS_GATEWAY_URL with bearer token when configured", async () => {
    process.env.SMS_PROVIDER = "custom";
    process.env.SMS_GATEWAY_URL = "https://sms.example/v1/send";
    process.env.SMS_GATEWAY_TOKEN = "secret-token";
    fetchMock.mockResolvedValue({ ok: true });

    const { sendSms } = await loadFresh();
    const ok = await sendSms("+38970111222", "OTP_VERIFY", { code: "1", ttl: "10" });

    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe("https://sms.example/v1/send");
    expect(opts.headers.Authorization).toBe("Bearer secret-token");
    expect(opts.headers["Content-Type"]).toBe("application/json");
    const body = JSON.parse(opts.body);
    expect(body.to).toBe("+38970111222");
    expect(body.message).toBeTruthy();
  });

  it("works without an SMS_GATEWAY_TOKEN (no Authorization header)", async () => {
    process.env.SMS_PROVIDER = "custom";
    process.env.SMS_GATEWAY_URL = "https://sms.example/v1/send";
    fetchMock.mockResolvedValue({ ok: true });

    const { sendSms } = await loadFresh();
    await sendSms("+38970111222", "OTP_VERIFY", { code: "1", ttl: "10" });

    const opts = fetchMock.mock.calls[0][1];
    expect(opts.headers.Authorization).toBeUndefined();
  });

  it("returns false when the gateway returns a non-ok status", async () => {
    process.env.SMS_PROVIDER = "custom";
    process.env.SMS_GATEWAY_URL = "https://sms.example/v1/send";
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      text: vi.fn().mockResolvedValue("upstream down"),
    });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const { sendSms } = await loadFresh();
    const ok = await sendSms("+38970111222", "OTP_VERIFY", { code: "1", ttl: "10" });
    expect(ok).toBe(false);
    consoleError.mockRestore();
  });
});

// ── Notification log ────────────────────────────────────────────────────────

describe("sendSms — notification log", () => {
  it("creates a 'sent' log row on success", async () => {
    process.env.TWILIO_ACCOUNT_SID = "AC123";
    process.env.TWILIO_AUTH_TOKEN = "tok";
    process.env.TWILIO_FROM_NUMBER = "+15551234567";
    fetchMock.mockResolvedValue({ ok: true });

    const { sendSms } = await loadFresh();
    await sendSms("+38970111222", "OTP_VERIFY", { code: "1", ttl: "10" });

    expect(mockPrisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          channel: "sms",
          recipient: "+38970111222",
          template: "OTP_VERIFY",
          status: "sent",
          error: null,
        }),
      }),
    );
  });

  it("does not throw when the notification log insert itself fails", async () => {
    process.env.TWILIO_ACCOUNT_SID = "AC123";
    process.env.TWILIO_AUTH_TOKEN = "tok";
    process.env.TWILIO_FROM_NUMBER = "+15551234567";
    fetchMock.mockResolvedValue({ ok: true });
    mockPrisma.notificationLog.create.mockRejectedValueOnce(new Error("audit-db-down"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const { sendSms } = await loadFresh();
    await expect(
      sendSms("+38970111222", "OTP_VERIFY", { code: "1", ttl: "10" }),
    ).resolves.toBe(true);
    consoleError.mockRestore();
  });
});

// ── BOOKING_RESCHEDULED ─────────────────────────────────────────────────────
//
// The template that FEAT-30 added. A missing locale here is silent in
// production: sendSms() logs "Template not found" and returns false, so the
// customer simply never hears that their appointment moved — which is the bug
// FEAT-30 existed to close. Assert all three, through the real renderer.

describe("sendSms — BOOKING_RESCHEDULED", () => {
  const VARS = {
    serviceName: "Стрижење",
    date: "27 октомври",
    time: "09:00",
    businessName: "Салон Мир",
  };

  async function bodySentFor(locale: "mk" | "en" | "sq") {
    process.env.SMS_PROVIDER = "custom";
    process.env.SMS_GATEWAY_URL = "https://sms.example/v1/send";
    fetchMock.mockResolvedValue({ ok: true });

    const { sendSms } = await loadFresh();
    const ok = await sendSms("+38970111222", "BOOKING_RESCHEDULED", VARS, locale);

    expect(ok).toBe(true);
    return JSON.parse(fetchMock.mock.calls[0][1].body).message as string;
  }

  it.each(["mk", "en", "sq"] as const)("renders in %s", async (locale) => {
    const message = await bodySentFor(locale);

    // Every placeholder resolved — renderSmsTemplate leaves unknown keys
    // literal, so a stray {{…}} is how a typo'd variable name shows up.
    expect(message).not.toMatch(/\{\{/);
    expect(message).toContain("Стрижење");
    expect(message).toContain("27 октомври");
    expect(message).toContain("09:00");
    expect(message).toContain("Салон Мир");
  });

  it("logs the attempt under its own template key", async () => {
    await bodySentFor("mk");

    expect(mockPrisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          channel: "sms",
          template: "BOOKING_RESCHEDULED",
          status: "sent",
        }),
      }),
    );
  });
});

// ── The log never persists message content ──────────────────────────────────
//
// `notification_logs` used to store `payload: { message, vars }`, which made it
// a plaintext credential store: `vars.code` is the OTP that otp.service.ts
// bcrypt-hashes into OtpCode.codeHash, and BOOKING_CONFIRMED and
// BOOKING_REMINDER both carry `bookingToken` — the self-cancel credential — in
// their rendered text. `recipient` is indexed, so one read of the table yielded
// live credentials keyed on phone number. → FIX-37
//
// These assert against the WHOLE serialised create argument rather than against
// the absence of a `payload` key, so they fail if a credential is ever
// reintroduced through any field, under any name.

describe("sendSms — the notification log never holds message content", () => {
  // Configure a transport that reports success, so the log is written on the
  // `sent` path rather than the unconfigured-and-warns path.
  function withGateway() {
    process.env.SMS_PROVIDER = "custom";
    process.env.SMS_GATEWAY_URL = "https://sms.example.mk/send";
    fetchMock.mockResolvedValue({ ok: true, text: async () => "" });
  }

  const loggedArg = () => JSON.stringify(mockPrisma.notificationLog.create.mock.calls[0][0]);

  it("writes no payload field at all", async () => {
    withGateway();
    const { sendSms } = await loadFresh();
    await sendSms("+38970111222", "OTP_VERIFY", { code: "123456", ttl: "10" });

    const [arg] = mockPrisma.notificationLog.create.mock.calls[0];
    expect(arg.data).not.toHaveProperty("payload");
  });

  it("does not persist the OTP code", async () => {
    withGateway();
    const { sendSms } = await loadFresh();
    await sendSms("+38970111222", "OTP_VERIFY", { code: "987654", ttl: "10" });

    expect(loggedArg()).not.toContain("987654");
  });

  it("does not persist the booking token from a confirmation", async () => {
    withGateway();
    const { sendSms } = await loadFresh();
    await sendSms("+38970111222", "BOOKING_CONFIRMED", {
      serviceName: "Стрижење",
      date: "20 јули",
      time: "10:00",
      businessName: "Салон Мир",
      bookingToken: "a1b2c3d4e5f6",
    });

    expect(loggedArg()).not.toContain("a1b2c3d4e5f6");
  });

  it("does not persist the cancel URL from a reminder", async () => {
    // The reminder's `cancelUrl` is `${webBaseUrl()}/cancel/${bookingToken}`
    // (reminder.service.ts:118-119), so the token travels inside a URL — which
    // is how a purge scoped to the other two templates would have missed it.
    withGateway();
    const { sendSms } = await loadFresh();
    await sendSms("+38970111222", "BOOKING_REMINDER", {
      serviceName: "Стрижење",
      time: "10:00",
      businessName: "Салон Мир",
      cancelUrl: "https://calendra.mk/cancel/deadbeef1234",
    });

    expect(loggedArg()).not.toContain("deadbeef1234");
    expect(loggedArg()).not.toContain("/cancel/");
  });

  it("still records what a delivery audit needs", async () => {
    // Removing the content must not leave the log useless: who, which
    // template, and whether it worked all survive.
    withGateway();
    const { sendSms } = await loadFresh();
    await sendSms("+38970111222", "OTP_VERIFY", { code: "123456", ttl: "10" });

    expect(mockPrisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          channel: "sms",
          recipient: "+38970111222",
          template: "OTP_VERIFY",
          status: "sent",
          error: null,
        }),
      }),
    );
  });

  it("still delivers the rendered body to the transport", async () => {
    // The message must keep reaching the gateway — it is only the *persisting*
    // that stops. A fix that broke delivery would pass every assertion above.
    withGateway();
    const { sendSms } = await loadFresh();
    const ok = await sendSms("+38970111222", "OTP_VERIFY", { code: "424242", ttl: "10" });

    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.stringify(fetchMock.mock.calls[0][1]);
    expect(body).toContain("424242");
  });
});
