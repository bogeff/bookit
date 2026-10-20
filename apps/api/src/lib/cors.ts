const DEFAULT_ORIGIN = "http://localhost:3000";

/**
 * Parse CORS_ORIGIN into the list of origins the API accepts.
 *
 * Comma-separated so one API can serve several exact origins — the dev API
 * answers both its stable Vercel alias and localhost. Exact matches only:
 * no wildcards or patterns, because CORS runs with `credentials: true`.
 */
export function parseCorsOrigins(raw: string | undefined): string[] {
  const origins = (raw ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return origins.length > 0 ? origins : [DEFAULT_ORIGIN];
}
