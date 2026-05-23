import { authenticator } from "otplib";
import QRCode from "qrcode";
import crypto from "crypto";

// Allow 1 step (30s) window on each side for clock drift
authenticator.options = { window: 1 };

export function generateTotpSecret(): string {
  return authenticator.generateSecret(20);
}

export async function generateTotpSetup(
  secret: string,
  email: string,
  issuer = "Calendra"
): Promise<{ uri: string; qrDataUrl: string }> {
  const uri = authenticator.keyuri(email, issuer, secret);
  const qrDataUrl = await QRCode.toDataURL(uri, { width: 200, margin: 1 });
  return { uri, qrDataUrl };
}

export function verifyTotpCode(token: string, secret: string): boolean {
  try {
    return authenticator.verify({ token, secret });
  } catch {
    return false;
  }
}

export function hashDeviceToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function generateDeviceToken(): string {
  return crypto.randomBytes(32).toString("hex");
}
