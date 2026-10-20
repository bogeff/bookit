import { describe, it, expect } from "vitest";
import { parseCorsOrigins, webBaseUrl } from "./cors";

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

describe("webBaseUrl", () => {
  it("prefers WEB_BASE_URL when set", () => {
    expect(webBaseUrl({ WEB_BASE_URL: "https://calendra.mk", CORS_ORIGIN: "https://other.mk" }))
      .toBe("https://calendra.mk");
  });

  it("strips a trailing slash so links do not double up", () => {
    expect(webBaseUrl({ WEB_BASE_URL: "https://calendra.mk/" })).toBe("https://calendra.mk");
  });

  it("falls back to the first CORS origin", () => {
    expect(webBaseUrl({ CORS_ORIGIN: "https://calendra.mk, http://localhost:3000" }))
      .toBe("https://calendra.mk");
  });

  it("falls back to localhost when nothing is configured", () => {
    expect(webBaseUrl({})).toBe("http://localhost:3000");
  });

  it("ignores an empty WEB_BASE_URL", () => {
    expect(webBaseUrl({ WEB_BASE_URL: "   ", CORS_ORIGIN: "https://calendra.mk" }))
      .toBe("https://calendra.mk");
  });
});
