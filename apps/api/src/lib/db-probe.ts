import { prisma } from "./prisma";
import { recordDatabaseFailure, recordDatabaseSuccess } from "./db-health";

/**
 * The one place that asks the database whether it is there.
 *
 * Used by `GET /health/ready`, and **not** by `GET /health` — Railway hits
 * `/health` every few seconds, and a query on that path would keep a
 * scale-to-zero Neon compute permanently awake, which is what exhausted the
 * free-plan allowance in November 2026.
 *
 * The result is cached for a minute so that a monitor pointed at the readiness
 * endpoint cannot multiply queries by accident. That caps the damage; it does
 * not remove it. **On the free plan, poll this no more often than hourly** —
 * any repeated probe is a repeated wake-up.
 * → 2026-11-27-single-production-environment, IMP-37
 */
export const PROBE_CACHE_MS = 60_000;

/** Neon's cold start is a few seconds; this is long enough to let it wake. */
export const PROBE_TIMEOUT_MS = 8_000;

export type ProbeResult = {
  ok: boolean;
  /** When the probe that produced this result actually ran. */
  at: string;
  /** True when the answer came from the cache rather than a fresh query. */
  cached: boolean;
  error?: string;
};

let cached: { at: number; ok: boolean; error?: string } | null = null;

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error(`Database probe timed out after ${ms}ms`), { code: "P1002" })),
      ms
    );
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer)) as Promise<T>;
}

export async function probeDatabase(now: number = Date.now()): Promise<ProbeResult> {
  if (cached !== null && now - cached.at < PROBE_CACHE_MS) {
    return {
      ok: cached.ok,
      at: new Date(cached.at).toISOString(),
      cached: true,
      ...(cached.error === undefined ? {} : { error: cached.error }),
    };
  }

  try {
    await withTimeout(prisma.$queryRaw`SELECT 1`, PROBE_TIMEOUT_MS);
    recordDatabaseSuccess(now);
    cached = { at: now, ok: true };
    return { ok: true, at: new Date(now).toISOString(), cached: false };
  } catch (err) {
    recordDatabaseFailure(err, now);
    // The message is the useful part of an outage — "exceeded the quota" is what
    // the November 2026 one said — so it is surfaced rather than swallowed. It
    // comes from the driver, not from user input.
    const error = (err instanceof Error ? err.message : String(err)).slice(0, 300);
    cached = { at: now, ok: false, error };
    return { ok: false, at: new Date(now).toISOString(), cached: false, error };
  }
}

/** Test seam, and a way to force the next probe to run for real. */
export function resetDatabaseProbeCache(): void {
  cached = null;
}
