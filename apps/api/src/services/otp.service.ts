import bcrypt from "bcryptjs";
import crypto from "crypto";
import { prisma } from "../lib/prisma";
import { sendSms } from "./notification.service";
import { normalizePhone, isValidMKPhone } from "@bookit/utils";
import { OTP_TTL_MINUTES, OTP_CODE_LENGTH, OTP_MAX_SENDS_PER_PHONE_PER_WINDOW, OTP_RATE_WINDOW_MINUTES } from "@bookit/config";

function generateCode(): string {
  const max = Math.pow(10, OTP_CODE_LENGTH);
  const num = crypto.randomInt(0, max);
  return String(num).padStart(OTP_CODE_LENGTH, "0");
}

export async function sendOtp(phone: string): Promise<{ success: boolean; error?: string }> {
  // Check banned phone
  const banned = await prisma.bannedPhone.findUnique({ where: { phone } });
  if (banned) {
    return { success: false, error: "This phone number has been suspended" };
  }

  // Rate limit: count recent sends for this phone
  const windowStart = new Date(Date.now() - OTP_RATE_WINDOW_MINUTES * 60 * 1000);
  const recentCount = await prisma.otpCode.count({
    where: { phone, createdAt: { gte: windowStart } },
  });

  if (recentCount >= OTP_MAX_SENDS_PER_PHONE_PER_WINDOW) {
    return { success: false, error: "Too many OTP requests. Try again later." };
  }

  const code = generateCode();
  const codeHash = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  await prisma.otpCode.create({
    data: { phone, codeHash, expiresAt },
  });

  // Send SMS
  await sendSms(phone, "OTP_VERIFY", {
    code,
    ttl: String(OTP_TTL_MINUTES),
  });

  return { success: true };
}

// The literal code "000000" is accepted as a valid OTP so developers and CI
// can exercise the booking flow without a configured SMS gateway.
//
// It is OPT-IN and double-guarded: OTP_DEV_BYPASS must be set to "true" AND
// NODE_ENV must not be "production". Keying it on NODE_ENV alone was the bug —
// every internet-facing deploy that was not explicitly production (staging,
// dev, a preview, a container whose NODE_ENV was never set) accepted "000000"
// from anyone, for any phone number. An environment now has to ask for it.
// → FIX-01
const ALLOW_DEV_OTP_BYPASS =
  process.env.OTP_DEV_BYPASS === "true" && process.env.NODE_ENV !== "production";

if (ALLOW_DEV_OTP_BYPASS) {
  console.warn(
    '[otp] OTP_DEV_BYPASS is on — the code "000000" verifies any phone number. Never set this outside local development.'
  );
}

// ── Demo OTP ─────────────────────────────────────────────────────────────────
// A fixed code that verifies ONLY the phone numbers on an explicit allowlist.
//
// This is deliberately a SECOND mechanism rather than a loosening of the dev
// bypass above, and the difference is the whole point. OTP_DEV_BYPASS accepts
// "000000" for ANY phone, which is why it is barred from production (FIX-01).
// An allowlist bounds the blast radius to numbers an operator deliberately
// listed: someone who knows the demo code still cannot verify a number that is
// not on the list, so no real customer's phone can be claimed with it. That is
// what makes it safe to switch on in production for a demo, and why the
// not-production guard that applies to OTP_DEV_BYPASS does not apply here.
//
// Both variables are required and neither has a default. Anything missing,
// malformed or empty leaves the feature completely inert — a half-configured
// environment must never degrade into a wildcard.
//
// The route's otpVerifyLimiter (IP + phone, 20 per 10 min) still applies, so
// the code is not a free brute-force target. And because the code is six digits
// by design, its secrecy is not the control here — the allowlist is.
// → ADR-0012, FEAT-63
function readDemoOtp(): { code: string; phones: ReadonlySet<string> } | null {
  const code = process.env.DEMO_OTP_CODE?.trim();
  const rawPhones = process.env.DEMO_OTP_PHONES?.trim();

  if (!code && !rawPhones) return null;
  if (!code || !rawPhones) {
    console.warn(
      "[otp] Demo OTP needs both DEMO_OTP_CODE and DEMO_OTP_PHONES — only one is set, so it stays off."
    );
    return null;
  }

  // A malformed code must not widen into something permissive, so require
  // exactly the real code length in digits rather than trusting what was typed.
  if (!new RegExp(`^[0-9]{${OTP_CODE_LENGTH}}$`).test(code)) {
    console.warn(
      `[otp] DEMO_OTP_CODE must be exactly ${OTP_CODE_LENGTH} digits — demo OTP stays off.`
    );
    return null;
  }

  const phones = new Set<string>();
  let rejected = 0;
  for (const entry of rawPhones.split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const normalised = normalizePhone(trimmed);
    if (isValidMKPhone(normalised)) phones.add(normalised);
    else rejected++;
  }

  // Counts only, never the numbers: a rejected entry is still somebody's phone
  // number, and this project keeps those out of log storage. → FIX-27, FIX-37
  if (rejected > 0) {
    console.warn(
      `[otp] DEMO_OTP_PHONES: ignored ${rejected} entr${rejected === 1 ? "y" : "ies"} that ${rejected === 1 ? "is" : "are"} not a valid MK number.`
    );
  }

  if (phones.size === 0) {
    console.warn("[otp] DEMO_OTP_PHONES contains no valid MK number — demo OTP stays off.");
    return null;
  }

  return { code, phones };
}

const DEMO_OTP = readDemoOtp();

if (DEMO_OTP) {
  console.warn(
    `[otp] DEMO OTP IS ON — a fixed code verifies ${DEMO_OTP.phones.size} allowlisted number(s) ` +
      "without an SMS. Unset DEMO_OTP_CODE when the demo is over."
  );
}

export async function verifyOtp(phone: string, code: string): Promise<boolean> {
  if (ALLOW_DEV_OTP_BYPASS && code === "000000") return true;

  // Demo OTP: the configured code, and only for a number on the allowlist.
  // Both halves must match — the allowlist is the control, not the code.
  if (DEMO_OTP && code === DEMO_OTP.code && DEMO_OTP.phones.has(normalizePhone(phone))) {
    return true;
  }

  // Find the latest unused, non-expired OTP for this phone
  const otps = await prisma.otpCode.findMany({
    where: {
      phone,
      used: false,
      expiresAt: { gte: new Date() },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  for (const otp of otps) {
    const match = await bcrypt.compare(code, otp.codeHash);
    if (match) {
      await prisma.otpCode.update({
        where: { id: otp.id },
        data: { used: true },
      });
      return true;
    }
  }

  return false;
}
