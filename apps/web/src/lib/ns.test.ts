import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { globSync } from "node:fs";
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

describe("every token() name resolves to a real CSS variable", () => {
  // `token('brand')` shipped emitting rgb(var(--ns-brand)) when no such
  // variable existed — `brand` is a literal in tailwind.config.ts, not a
  // variable — so two primary buttons rendered white-on-white. Nothing in the
  // type system catches a misspelt or absent token name, so this does.
  const css = readFileSync(
    join(__dirname, "..", "app", "globals.css"),
    "utf8",
  );
  const declared = new Set(
    [...css.matchAll(/--ns-([a-z0-9-]+)\s*:/g)].map((m) => m[1]),
  );

  const sources = globSync(join(__dirname, "..", "**", "*.tsx"));
  const used = new Set<string>();
  for (const file of sources) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/\btoken\(\s*['"]([a-z0-9-]+)['"]/g)) {
      used.add(m[1]);
    }
  }

  it("finds call sites at all, so an empty pass cannot look green", () => {
    expect(used.size).toBeGreaterThan(0);
  });

  it.each([...used].sort())("--ns-%s is declared in globals.css", (name) => {
    expect(declared.has(name)).toBe(true);
  });
});
