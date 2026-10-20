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

/**
 * The public web origin, used to build links that land in a customer's inbox
 * (password reset today; review invitations later).
 *
 * WEB_BASE_URL wins when set. Otherwise it falls back to the first entry of
 * CORS_ORIGIN, which is already the list of web origins this API trusts — so
 * an environment that is correctly configured for CORS needs no new variable,
 * and one that is not cannot accidentally mail out a link to an origin the
 * API would refuse.
 */
export function webBaseUrl(
  env: { WEB_BASE_URL?: string; CORS_ORIGIN?: string } = process.env
): string {
  const explicit = env.WEB_BASE_URL?.trim().replace(/\/+$/, "");
  if (explicit) return explicit;
  return parseCorsOrigins(env.CORS_ORIGIN)[0] as string;
}
