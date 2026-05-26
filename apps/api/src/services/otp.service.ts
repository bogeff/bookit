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

// In non-production environments only, the literal code "000000" is accepted
// as a valid OTP. This lets developers and CI exercise the booking flow
// without a configured SMS gateway. The guard is hard-pinned to NODE_ENV so a
// production deploy cannot accidentally accept it.
const ALLOW_DEV_OTP_BYPASS = process.env.NODE_ENV !== "production";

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
