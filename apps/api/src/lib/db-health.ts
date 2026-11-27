/**
 * What the process has lately observed about the database's reachability.
 *
 * This exists because of a ten-day outage nobody saw. From 2026-11-17 the Neon
 * project answered HTTP 402 — quota exhausted — and every database-backed
 * endpoint returned 500, while `/health` kept returning 200 because it never
 * queried anything. Railway's healthcheck uses that same path, so the container
 * reported healthy throughout. → 2026-11-27-single-production-environment
 *
 * The fix is deliberately passive. Observations come from work the process was
 * going to do anyway — the boot `$connect()`, and failures surfacing in the
 * global error handler — so reporting costs no extra query. That matters here:
 * Neon suspends an idle compute after five minutes, so a health endpoint that
 * polled the database would hold the compute awake and re-create the very
 * outage it is meant to detect (IMP-37).
 */

/** Failures older than this stop counting towards `errorsRecent`. */
export const ERROR_WINDOW_MINUTES = 15;

type Failure = { at: number; code: string; message: string };

let lastOkAt: number | null = null;
let failures: Failure[] = [];

export type DatabaseHealth = {
  /** `failing` once a reachability error is the most recent thing we saw. */
  state: "ok" | "failing" | "unknown";
  lastOkAt: string | null;
  lastErrorAt: string | null;
  lastErrorCode: string | null;
  /** Reachability failures inside the last {@link ERROR_WINDOW_MINUTES}. */
  errorsRecent: number;
  windowMinutes: number;
};

/**
 * Is this error the database being unreachable, rather than the database
 * working and refusing a query?
 *
 * Deliberately narrow. A unique-constraint violation (P2002) or a missing row
 * (P2025) means the database answered, so it must not be reported as an
 * outage — a health signal that fires on ordinary validation errors is one
 * nobody will trust.
 */
export function isDatabaseError(err: unknown): boolean {
  if (err === null || typeof err !== "object") return false;

  const name = String((err as { name?: unknown }).name ?? "");
  if (name === "PrismaClientInitializationError" || name === "PrismaClientRustPanicError") {
    return true;
  }

  // P1xxx are Prisma's connection-layer codes; P5xxx come from a data proxy.
  const code = String((err as { code?: unknown }).code ?? "");
  const CONNECTION_CODES = new Set([
    "P1000", // authentication failed
    "P1001", // can't reach database server
    "P1002", // connection timed out
    "P1008", // operation timed out
    "P1017", // server has closed the connection
    "ECONNREFUSED",
    "ENOTFOUND",
    "ETIMEDOUT",
    "EAI_AGAIN",
  ]);
  if (CONNECTION_CODES.has(code) || /^P5\d{3}$/.test(code)) return true;

  const message = String((err as { message?: unknown }).message ?? "");
  return [
    "exceeded the quota", // Neon, HTTP 402 — the November 2026 outage
    "Can't reach database server",
    "Connection terminated",
    "Connection refused",
    "too many connections",
    "database system is starting up",
  ].some((needle) => message.toLowerCase().includes(needle.toLowerCase()));
}

function codeOf(err: unknown): string {
  if (err === null || typeof err !== "object") return "UNKNOWN";
  const code = (err as { code?: unknown }).code;
  if (typeof code === "string" && code.length > 0) return code;
  const name = (err as { name?: unknown }).name;
  if (typeof name === "string" && name.length > 0) return name;
  return "UNKNOWN";
}

function messageOf(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

export function recordDatabaseSuccess(at: number = Date.now()): void {
  lastOkAt = at;
}

/** Records unconditionally — the caller decides with {@link isDatabaseError}. */
export function recordDatabaseFailure(err: unknown, at: number = Date.now()): void {
  failures.push({ at, code: codeOf(err), message: messageOf(err).slice(0, 300) });
  // Keep the array from growing without bound while an outage runs: only the
  // window matters, plus the most recent failure for `lastErrorAt`.
  if (failures.length > 100) failures = failures.slice(-100);
}

export function databaseHealth(now: number = Date.now()): DatabaseHealth {
  const windowStart = now - ERROR_WINDOW_MINUTES * 60 * 1000;
  const recent = failures.filter((f) => f.at >= windowStart);
  const last = failures.length > 0 ? failures[failures.length - 1] : null;

  let state: DatabaseHealth["state"];
  if (last !== null && (lastOkAt === null || last.at >= lastOkAt)) {
    state = "failing";
  } else if (lastOkAt !== null) {
    state = "ok";
  } else {
    state = "unknown";
  }

  return {
    state,
    lastOkAt: lastOkAt === null ? null : new Date(lastOkAt).toISOString(),
    lastErrorAt: last === null ? null : new Date(last.at).toISOString(),
    lastErrorCode: last === null ? null : last.code,
    errorsRecent: recent.length,
    windowMinutes: ERROR_WINDOW_MINUTES,
  };
}

/** Test seam. Module state is process-wide and would leak between tests. */
export function resetDatabaseHealth(): void {
  lastOkAt = null;
  failures = [];
}
