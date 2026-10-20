import dns from "dns/promises";
import net from "net";

// ─────────────────────────────────────────────────────────────────────────────
// SSRF guard for outbound fetches against user-supplied URLs (e.g. iCal sync).
//
// A tenant who can make the server fetch an arbitrary URL can reach the cloud
// metadata endpoint (169.254.169.254), localhost-only admin panels, and other
// internal services. We defend by:
//   1. allowing only http/https,
//   2. resolving the hostname and rejecting any private / loopback / link-local
//      / unspecified address (blocks both IP-literal and DNS-based SSRF),
//   3. capping response size and wall-clock time at the call site.
//
// TOCTOU DNS-rebinding (host resolves public here, private at fetch time) is a
// far higher bar and out of scope for this guard; the address check stops the
// overwhelming majority of practical SSRF.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns true when an IP address is one that must never be reached by a
 * server-side fetch of a user-supplied URL. Covers IPv4 and IPv6 private,
 * loopback, link-local, unique-local, and unspecified ranges.
 */
export function isBlockedAddress(ip: string): boolean {
  const type = net.isIP(ip);
  if (type === 4) return isBlockedIpv4(ip);
  if (type === 6) return isBlockedIpv6(ip);
  // Not a parseable IP — treat as blocked; we should only ever be handed
  // resolved addresses here.
  return true;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8 "this host"
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local (cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

function isBlockedIpv6(ip: string): boolean {
  const addr = ip.toLowerCase().split("%")[0]; // strip zone id
  if (addr === "::" || addr === "::1") return true; // unspecified / loopback
  if (addr.startsWith("fe80")) return true; // link-local
  if (addr.startsWith("fc") || addr.startsWith("fd")) return true; // unique-local fc00::/7
  if (addr.startsWith("ff")) return true; // multicast
  // IPv4-mapped (::ffff:a.b.c.d) — validate the embedded v4 address
  const mapped = addr.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isBlockedIpv4(mapped[1]);
  return false;
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
}

/**
 * Fetch a user-supplied URL with SSRF protection. Rejects non-http(s) schemes
 * and hosts that resolve to a blocked address. Returns the response body as
 * text, capped at maxBytes. Throws on any violation or network/timeout error.
 */
export async function safeFetchText(
  rawUrl: string,
  opts: SafeFetchOptions = {},
): Promise<string> {
  const timeoutMs = opts.timeoutMs ?? 5000;
  const maxBytes = opts.maxBytes ?? 1024 * 1024; // 1 MB

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("INVALID_URL");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("BLOCKED_SCHEME");
  }

  // Resolve every address the hostname maps to and ensure none is internal.
  // An IP literal resolves to itself, so this also covers http://169.254.169.254.
  const addresses = await dns.lookup(url.hostname, { all: true });
  if (addresses.length === 0 || addresses.some((a) => isBlockedAddress(a.address))) {
    throw new Error("BLOCKED_ADDRESS");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      redirect: "error", // a redirect could point at an internal host post-check
    });
    if (!res.ok) throw new Error(`FETCH_FAILED_${res.status}`);

    // Read with a hard byte cap so a giant response can't exhaust memory.
    const reader = res.body?.getReader();
    if (!reader) return "";
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.length;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error("RESPONSE_TOO_LARGE");
        }
        chunks.push(value);
      }
    }
    return Buffer.concat(chunks).toString("utf-8");
  } finally {
    clearTimeout(timer);
  }
}
