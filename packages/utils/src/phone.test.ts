import { describe, it, expect } from "vitest";
import { normalizePhone, isValidMKPhone, maskPhone } from "./phone";

describe("normalizePhone", () => {
  it("preserves E.164 format with country code", () => {
    expect(normalizePhone("+38970123456")).toBe("+38970123456");
  });

  it("converts local 07X format to E.164", () => {
    expect(normalizePhone("070123456")).toBe("+38970123456");
  });

  it("converts bare 8-digit local number", () => {
    expect(normalizePhone("70123456")).toBe("+38970123456");
  });

  it("converts 389XX country code without +", () => {
    expect(normalizePhone("38970123456")).toBe("+38970123456");
  });

  it("strips spaces before normalizing", () => {
    expect(normalizePhone("+389 70 123 456")).toBe("+38970123456");
  });

  it("strips dashes before normalizing", () => {
    expect(normalizePhone("070-123-456")).toBe("+38970123456");
  });
});

describe("isValidMKPhone", () => {
  it("returns true for valid E.164 MK number", () => {
    expect(isValidMKPhone("+38970123456")).toBe(true);
  });

  it("returns true for a different valid prefix", () => {
    expect(isValidMKPhone("+38971123456")).toBe(true);
  });

  it("returns false for local format (not E.164)", () => {
    expect(isValidMKPhone("070123456")).toBe(false);
  });

  it("returns false if number is too short", () => {
    expect(isValidMKPhone("+389701234")).toBe(false);
  });

  it("returns false if number is too long", () => {
    expect(isValidMKPhone("+3897012345678")).toBe(false);
  });

  it("returns false for wrong country code", () => {
    expect(isValidMKPhone("+447012345678")).toBe(false);
  });

  it("returns false when non-digit characters follow country code", () => {
    expect(isValidMKPhone("+389AB123456")).toBe(false);
  });
});

describe("maskPhone", () => {
  it("masks digits after position 7", () => {
    expect(maskPhone("+38970123456")).toBe("+389701••••••");
  });

  it("returns short strings unchanged", () => {
    expect(maskPhone("+389")).toBe("+389");
  });

  it("produces exactly 6 bullet characters at the end", () => {
    const masked = maskPhone("+38970123456");
    expect(masked).toMatch(/^.{7}•{6}$/);
  });
});
