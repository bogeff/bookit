import { describe, it, expect } from "vitest";
import { glow, line, scrim, shade, token, RED_GRADIENT } from "./ns";

describe("glow", () => {
  it("scales the brand red by the theme's glow multiplier", () => {
    expect(glow(0.5)).toBe("rgb(232 8 25 / calc(0.5 * var(--ns-glow)))");
  });
});

describe("shade", () => {
  it("scales the shadow colour by the theme's shadow multiplier", () => {
    expect(shade(0.9)).toBe("rgb(var(--ns-shadow) / calc(0.9 * var(--ns-shadow-k)))");
  });
});

describe("scrim", () => {
  it("scales the backdrop by the theme's scrim multiplier", () => {
    expect(scrim(0.7)).toBe("rgb(var(--ns-scrim) / calc(0.7 * var(--ns-scrim-k)))");
  });
});

describe("line", () => {
  it("takes a plain alpha — the colour itself flips with the theme", () => {
    expect(line(0.06)).toBe("rgb(var(--ns-line) / 0.06)");
  });
});

describe("token", () => {
  it("renders a bare token colour", () => {
    expect(token("ok")).toBe("rgb(var(--ns-ok))");
  });

  it("renders a token with an alpha", () => {
    expect(token("brand", 0.12)).toBe("rgb(var(--ns-brand) / 0.12)");
  });

  it("names the variable rather than a value, so the theme decides", () => {
    expect(token("ink")).toContain("--ns-ink");
    expect(token("ink")).not.toMatch(/#|rgb\(\d/);
  });
});

describe("RED_GRADIENT", () => {
  it("is still a literal gradient", () => {
    // Pre-dates the token helper; kept so the one caller does not change shape.
    expect(RED_GRADIENT).toContain("linear-gradient");
  });
});
