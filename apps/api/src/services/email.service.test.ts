import { describe, it, expect, vi, beforeEach } from "vitest";

const sendMail = vi.hoisted(() => vi.fn().mockResolvedValue({}));
vi.mock("nodemailer", () => ({
  default: { createTransport: vi.fn(() => ({ sendMail })) },
}));

beforeEach(() => {
  vi.clearAllMocks();
  // Reset env between tests so each one can flip SMTP_USER/PASS independently.
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
});

async function loadFresh() {
  vi.resetModules();
  return import("./email.service");
}

describe("sendRegistrationConfirmation", () => {
  it("skips sending when SMTP credentials are not configured", async () => {
    const { sendRegistrationConfirmation } = await loadFresh();
    await sendRegistrationConfirmation({
      firstName: "Ana",
      email: "a@b.com",
      businessName: "Salon",
    });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("sends a confirmation email when SMTP credentials are configured", async () => {
    process.env.SMTP_USER = "u@b.com";
    process.env.SMTP_PASS = "x";
    const { sendRegistrationConfirmation } = await loadFresh();

    await sendRegistrationConfirmation({
      firstName: "Ana",
      email: "ana@example.com",
      businessName: "Salon Bella",
    });

    expect(sendMail).toHaveBeenCalledTimes(1);
    const call = sendMail.mock.calls[0][0];
    expect(call.to).toBe("ana@example.com");
    expect(call.subject).toContain("Calendra");
    // Both MK and EN business name should appear in the HTML body.
    expect(call.html).toContain("Salon Bella");
    // Personalised greeting.
    expect(call.html).toContain("Ana");
  });

  it("uses SMTP_FROM env when set", async () => {
    process.env.SMTP_USER = "u@b.com";
    process.env.SMTP_PASS = "x";
    process.env.SMTP_FROM = "From Test <test@calendra.mk>";
    const { sendRegistrationConfirmation } = await loadFresh();

    await sendRegistrationConfirmation({
      firstName: "Ana",
      email: "ana@example.com",
      businessName: "Salon",
    });

    expect(sendMail.mock.calls[0][0].from).toBe("From Test <test@calendra.mk>");
    delete process.env.SMTP_FROM;
  });
});

describe("sendAdminRegistrationAlert", () => {
  it("skips sending when SMTP not configured", async () => {
    const { sendAdminRegistrationAlert } = await loadFresh();
    await sendAdminRegistrationAlert({
      firstName: "A",
      lastName: "B",
      email: "x@y",
      phone: "+38970111222",
      businessName: "Biz",
      businessId: "biz-1",
    });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("sends to ADMIN_EMAIL with all business details", async () => {
    process.env.SMTP_USER = "u@b.com";
    process.env.SMTP_PASS = "x";
    process.env.ADMIN_EMAIL = "admin@calendra.mk";
    const { sendAdminRegistrationAlert } = await loadFresh();

    await sendAdminRegistrationAlert({
      firstName: "Ana",
      lastName: "Stojkova",
      email: "ana@example.com",
      phone: "+38970111222",
      businessName: "Salon Bella",
      city: "Skopje",
      ebms: "1234567",
      edbs: "1234567890123",
      businessId: "biz-uuid",
    });

    expect(sendMail).toHaveBeenCalledTimes(1);
    const call = sendMail.mock.calls[0][0];
    expect(call.to).toBe("admin@calendra.mk");
    expect(call.subject).toContain("Salon Bella");
    expect(call.html).toContain("Ana Stojkova");
    expect(call.html).toContain("+38970111222");
    expect(call.html).toContain("Skopje");
    expect(call.html).toContain("1234567");
    expect(call.html).toContain("1234567890123");
    expect(call.html).toContain("biz-uuid");

    delete process.env.ADMIN_EMAIL;
  });

  // FIX-02: ADMIN_EMAIL used to fall back to a hardcoded personal address, so
  // an unset env var silently routed registration alerts to one individual.
  it("sends nothing when ADMIN_EMAIL is unset, rather than to a default address", async () => {
    process.env.SMTP_USER = "u@b.com";
    process.env.SMTP_PASS = "x";
    delete process.env.ADMIN_EMAIL;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { sendAdminRegistrationAlert } = await loadFresh();

    await sendAdminRegistrationAlert({
      firstName: "Ana",
      lastName: "Stojkova",
      email: "ana@example.com",
      phone: "+38970111222",
      businessName: "Salon Bella",
      businessId: "biz-uuid",
    });

    expect(sendMail).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("ADMIN_EMAIL is not set"));
    warn.mockRestore();
  });

  it("omits empty/null fields from the HTML rather than rendering 'undefined'", async () => {
    process.env.SMTP_USER = "u@b.com";
    process.env.SMTP_PASS = "x";
    process.env.ADMIN_EMAIL = "admin@calendra.mk";
    const { sendAdminRegistrationAlert } = await loadFresh();

    await sendAdminRegistrationAlert({
      firstName: "A",
      lastName: "B",
      email: "x@y",
      phone: "+38970111222",
      businessName: "Biz",
      city: null,
      ebms: null,
      edbs: null,
      businessId: "biz-1",
    });

    const html = sendMail.mock.calls[0][0].html;
    // Labels for empty fields should not render — checked by ensuring the
    // raw "null"/"undefined" string is not present.
    expect(html).not.toContain("null");
    expect(html).not.toContain("undefined");
  });
});
