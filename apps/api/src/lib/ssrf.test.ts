import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// dns/promises is mocked so safeFetchText is deterministic and offline.
const mockLookup = vi.hoisted(() => vi.fn());
vi.mock("dns/promises", () => ({ default: { lookup: mockLookup }, lookup: mockLookup }));

import { isBlockedAddress, safeFetchText } from "./ssrf";

beforeEach(() => {
  vi.clearAllMocks();
});

// ── isBlockedAddress (pure) ──────────────────────────────────────────────────

describe("isBlockedAddress — IPv4", () => {
  it.each([
    "10.0.0.1",        // private /8
    "10.255.255.255",
    "127.0.0.1",       // loopback
    "169.254.169.254", // link-local / cloud metadata
    "172.16.0.1",      // private /12 low
    "172.31.255.255",  // private /12 high
    "192.168.1.1",     // private /16
    "0.0.0.0",         // this-host
    "100.64.0.1",      // CGNAT
    "224.0.0.1",       // multicast
    "240.0.0.1",       // reserved
  ])("blocks %s", (ip) => {
    expect(isBlockedAddress(ip)).toBe(true);
  });

  it.each([
    "8.8.8.8",
    "1.1.1.1",
    "172.15.255.255", // just below the /12 private range
    "172.32.0.1",     // just above the /12 private range
    "192.167.255.255",
    "100.63.255.255", // just below CGNAT
    "100.128.0.1",    // just above CGNAT
    "93.184.216.34",  // example.com
  ])("allows public %s", (ip) => {
    expect(isBlockedAddress(ip)).toBe(false);
  });
});

describe("isBlockedAddress — IPv6", () => {
  it.each([
    "::1",                 // loopback
    "::",                  // unspecified
    "fe80::1",             // link-local
    "fc00::1",             // unique-local
    "fd12:3456::1",        // unique-local
    "ff02::1",             // multicast
    "::ffff:127.0.0.1",    // v4-mapped loopback
    "::ffff:169.254.169.254",
  ])("blocks %s", (ip) => {
    expect(isBlockedAddress(ip)).toBe(true);
  });

  it.each([
    "2606:4700:4700::1111", // cloudflare public
    "::ffff:8.8.8.8",       // v4-mapped public
  ])("allows public %s", (ip) => {
    expect(isBlockedAddress(ip)).toBe(false);
  });
});

describe("isBlockedAddress — malformed", () => {
  it("blocks non-IP strings", () => {
    expect(isBlockedAddress("not-an-ip")).toBe(true);
    expect(isBlockedAddress("")).toBe(true);
    expect(isBlockedAddress("999.999.999.999")).toBe(true);
  });
});

// ── safeFetchText ────────────────────────────────────────────────────────────

describe("safeFetchText", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  function bodyOf(text: string): ReadableStream<Uint8Array> {
    const bytes = new TextEncoder().encode(text);
    return new ReadableStream({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    });
  }

  it("rejects a non-http(s) scheme without doing DNS", async () => {
    await expect(safeFetchText("file:///etc/passwd")).rejects.toThrow("BLOCKED_SCHEME");
    expect(mockLookup).not.toHaveBeenCalled();
  });

  it("rejects an unparseable URL", async () => {
    await expect(safeFetchText("http://")).rejects.toThrow(/INVALID_URL|BLOCKED/);
  });

  it("rejects when the host resolves to a private address", async () => {
    mockLookup.mockResolvedValue([{ address: "169.254.169.254", family: 4 }]);
    await expect(safeFetchText("http://metadata.evil.com/")).rejects.toThrow("BLOCKED_ADDRESS");
  });

  it("rejects when ANY resolved address is private (DNS multi-record)", async () => {
    mockLookup.mockResolvedValue([
      { address: "93.184.216.34", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ]);
    await expect(safeFetchText("http://mixed.example.com/")).rejects.toThrow("BLOCKED_ADDRESS");
  });

  it("rejects when DNS returns no records", async () => {
    mockLookup.mockResolvedValue([]);
    await expect(safeFetchText("http://nowhere.example.com/")).rejects.toThrow("BLOCKED_ADDRESS");
  });

  it("fetches and returns text for a public host", async () => {
    mockLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: bodyOf("BEGIN:VCALENDAR"),
    }) as unknown as typeof fetch;

    const text = await safeFetchText("https://cal.example.com/feed.ics");
    expect(text).toBe("BEGIN:VCALENDAR");
  });

  it("throws when the upstream responds non-2xx", async () => {
    mockLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404 }) as unknown as typeof fetch;
    await expect(safeFetchText("https://cal.example.com/feed.ics")).rejects.toThrow("FETCH_FAILED_404");
  });

  it("aborts a response that exceeds maxBytes", async () => {
    mockLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: bodyOf("x".repeat(50)),
    }) as unknown as typeof fetch;
    await expect(
      safeFetchText("https://cal.example.com/feed.ics", { maxBytes: 10 }),
    ).rejects.toThrow("RESPONSE_TOO_LARGE");
  });

  it("forbids redirects (redirect: error)", async () => {
    mockLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true, body: bodyOf("ok") });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    await safeFetchText("https://cal.example.com/feed.ics");
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://cal.example.com/feed.ics",
      expect.objectContaining({ redirect: "error" }),
    );
  });
});
