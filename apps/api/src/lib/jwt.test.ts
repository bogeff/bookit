import { describe, it, expect } from "vitest";
import jwt from "jsonwebtoken";
import { signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken } from "./jwt";
import type { JwtPayload } from "@bookit/types";

const PAYLOAD: JwtPayload = {
  sub: "user-123",
  role: "clientAdmin",
  businessId: "biz-456",
};

describe("signAccessToken / verifyAccessToken", () => {
  it("signs and verifies a valid access token", () => {
    const token = signAccessToken(PAYLOAD);
    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe("user-123");
    expect(decoded.role).toBe("clientAdmin");
    expect(decoded.businessId).toBe("biz-456");
  });

  it("encodes all JwtPayload fields", () => {
    const payload: JwtPayload = {
      sub: "u1",
      role: "internalAdmin",
      impersonating: true,
      originalAdminId: "admin-1",
    };
    const token = signAccessToken(payload);
    const decoded = verifyAccessToken(token);
    expect(decoded.impersonating).toBe(true);
    expect(decoded.originalAdminId).toBe("admin-1");
  });

  it("throws for a tampered token", () => {
    const token = signAccessToken(PAYLOAD);
    const tampered = token.slice(0, -5) + "XXXXX";
    expect(() => verifyAccessToken(tampered)).toThrow();
  });

  it("throws for an already-expired token", () => {
    // expiresIn: -1 means the token expired 1 second ago
    const expired = jwt.sign(PAYLOAD, "test-jwt-secret", { expiresIn: -1 } as jwt.SignOptions);
    expect(() => verifyAccessToken(expired)).toThrow();
  });

  it("throws for a completely invalid string", () => {
    expect(() => verifyAccessToken("not.a.token")).toThrow();
  });
});

describe("signRefreshToken / verifyRefreshToken", () => {
  it("signs and verifies a refresh token", () => {
    const token = signRefreshToken("user-123");
    const decoded = verifyRefreshToken(token);
    expect(decoded.sub).toBe("user-123");
  });

  it("throws for a tampered refresh token", () => {
    const token = signRefreshToken("user-123");
    const tampered = token.slice(0, -5) + "ZZZZZ";
    expect(() => verifyRefreshToken(tampered)).toThrow();
  });

  it("throws when an access token is used as a refresh token", () => {
    // Access and refresh tokens are signed with different secrets
    const accessToken = signAccessToken(PAYLOAD);
    expect(() => verifyRefreshToken(accessToken)).toThrow();
  });
});
