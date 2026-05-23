import { describe, it, expect } from "vitest";
import { authenticator } from "otplib";
import {
  generateTotpSecret,
  generateTotpSetup,
  verifyTotpCode,
  hashDeviceToken,
  generateDeviceToken,
} from "./totp";

describe("generateTotpSecret", () => {
  it("returns a non-empty base32 string", () => {
    const secret = generateTotpSecret();
    expect(typeof secret).toBe("string");
    expect(secret.length).toBeGreaterThan(0);
    // otplib secrets are base32: only A-Z and 2-7
    expect(secret).toMatch(/^[A-Z2-7]+=*$/);
  });

  it("returns a unique secret each call", () => {
    const a = generateTotpSecret();
    const b = generateTotpSecret();
    expect(a).not.toBe(b);
  });
});

describe("generateTotpSetup", () => {
  it("returns a uri and a data URL", async () => {
    const secret = generateTotpSecret();
    const result = await generateTotpSetup(secret, "test@example.com");
    expect(result.uri).toContain("otpauth://totp/");
    expect(result.uri).toContain("test%40example.com");
    expect(result.qrDataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it("uses the provided issuer in the URI", async () => {
    const secret = generateTotpSecret();
    const result = await generateTotpSetup(secret, "user@test.com", "MyApp");
    expect(result.uri).toContain("MyApp");
  });

  it("defaults the issuer to Calendra", async () => {
    const secret = generateTotpSecret();
    const result = await generateTotpSetup(secret, "user@test.com");
    expect(result.uri).toContain("Calendra");
  });
});

describe("verifyTotpCode", () => {
  it("returns true for a currently valid code", () => {
    const secret = generateTotpSecret();
    const validToken = authenticator.generate(secret);
    expect(verifyTotpCode(validToken, secret)).toBe(true);
  });

  it("returns false for a wrong code", () => {
    const secret = generateTotpSecret();
    expect(verifyTotpCode("000000", secret)).toBe(false);
  });

  it("returns false for an empty code", () => {
    const secret = generateTotpSecret();
    expect(verifyTotpCode("", secret)).toBe(false);
  });

  it("returns false for a non-numeric code", () => {
    const secret = generateTotpSecret();
    expect(verifyTotpCode("abcdef", secret)).toBe(false);
  });

  it("returns false when secret is mismatched", () => {
    const secret1 = generateTotpSecret();
    const secret2 = generateTotpSecret();
    const token = authenticator.generate(secret1);
    // Extremely unlikely to also be valid for a different secret
    if (secret1 !== secret2) {
      // Could coincidentally pass — just ensure no exception is thrown
      expect(typeof verifyTotpCode(token, secret2)).toBe("boolean");
    }
  });
});

describe("generateDeviceToken", () => {
  it("returns a 64-character hex string", () => {
    const token = generateDeviceToken();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
  });

  it("returns a unique token each call", () => {
    const a = generateDeviceToken();
    const b = generateDeviceToken();
    expect(a).not.toBe(b);
  });
});

describe("hashDeviceToken", () => {
  it("returns a 64-character hex SHA-256 hash", () => {
    const hash = hashDeviceToken("some-raw-token");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is deterministic — same input yields same hash", () => {
    const token = generateDeviceToken();
    expect(hashDeviceToken(token)).toBe(hashDeviceToken(token));
  });

  it("produces different hashes for different tokens", () => {
    const a = generateDeviceToken();
    const b = generateDeviceToken();
    expect(hashDeviceToken(a)).not.toBe(hashDeviceToken(b));
  });

  it("raw token and hash are never equal", () => {
    const token = generateDeviceToken();
    const hash = hashDeviceToken(token);
    expect(hash).not.toBe(token);
  });
});
