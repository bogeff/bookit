import { describe, it, expect } from "vitest";
import { parseCorsOrigins } from "./cors";

describe("parseCorsOrigins", () => {
  it("defaults to localhost:3000 when unset", () => {
    expect(parseCorsOrigins(undefined)).toEqual(["http://localhost:3000"]);
  });

  it("defaults to localhost:3000 when empty or only separators", () => {
    expect(parseCorsOrigins("")).toEqual(["http://localhost:3000"]);
    expect(parseCorsOrigins(" , ,")).toEqual(["http://localhost:3000"]);
  });

  it("accepts a single origin", () => {
    expect(parseCorsOrigins("https://calendra.mk")).toEqual(["https://calendra.mk"]);
  });

  it("splits a comma-separated list and trims whitespace", () => {
    expect(parseCorsOrigins("https://calendra-dev.vercel.app , http://localhost:3000")).toEqual([
      "https://calendra-dev.vercel.app",
      "http://localhost:3000",
    ]);
  });

  it("strips trailing slashes, which browsers never send in Origin", () => {
    expect(parseCorsOrigins("https://calendra.mk/")).toEqual(["https://calendra.mk"]);
  });
});
