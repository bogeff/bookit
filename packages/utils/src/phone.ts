const MK_COUNTRY_CODE = "+389";

// Normalise a Macedonian phone number to E.164 format (+389XXXXXXXX)
// Accepts: 07XXXXXXXX, 007XXXXXXXX, +38907XXXXXXXX, 389XXXXXXXX
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");

  if (digits.startsWith("389")) {
    return `+${digits}`;
  }
  if (digits.startsWith("0")) {
    return `${MK_COUNTRY_CODE}${digits.slice(1)}`;
  }
  // Assume bare local number (e.g. 70123456)
  return `${MK_COUNTRY_CODE}${digits}`;
}

// Returns true if the string is a valid E.164 Macedonian number
export function isValidMKPhone(phone: string): boolean {
  return /^\+389[0-9]{8}$/.test(phone);
}

// Mask phone for display: +389 070 ****** → +389 070 ••••••
export function maskPhone(phone: string): string {
  if (phone.length < 6) return phone;
  return phone.slice(0, 7) + "••••••";
}
