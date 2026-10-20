import bcrypt from "bcryptjs";
import crypto from "crypto";
import { prisma } from "../lib/prisma";
import { sendSms } from "./notification.service";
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

export async function verifyOtp(phone: string, code: string): Promise<boolean> {
  if (ALLOW_DEV_OTP_BYPASS && code === "000000") return true;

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
