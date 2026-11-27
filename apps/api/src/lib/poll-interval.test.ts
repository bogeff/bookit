import { describe, it, expect, vi, afterEach } from "vitest";
import { pollMinutes } from "./poll-interval";

describe("pollMinutes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("falls back when the variable is unset", () => {
    expect(pollMinutes(undefined, 60)).toBe(60);
  });

  it("falls back when the variable is empty or whitespace", () => {
    expect(pollMinutes("", 60)).toBe(60);
    expect(pollMinutes("   ", 60)).toBe(60);
  });

  it("reads a plain integer", () => {
    expect(pollMinutes("15", 60)).toBe(15);
  });

  it("reads a fractional value", () => {
    expect(pollMinutes("0.5", 60)).toBe(0.5);
  });

  it("treats 0 as a deliberate off switch rather than a fallback", () => {
    expect(pollMinutes("0", 60)).toBe(0);
  });

  it("warns and falls back on a non-numeric value", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(pollMinutes("hourly", 60)).toBe(60);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("warns and falls back on a negative value", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(pollMinutes("-5", 60)).toBe(60);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("warns and falls back on Infinity", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(pollMinutes("Infinity", 60)).toBe(60);
    expect(warn).toHaveBeenCalledOnce();
  });
});
