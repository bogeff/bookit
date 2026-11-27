/**
 * How often an in-process worker polls, in minutes, read from the environment.
 *
 * Every poll wakes the database. Neon suspends an idle compute after five
 * minutes, so a five-minute poll keeps it awake around the clock — which is
 * exactly what exhausted the free-plan allowance in November 2026 and left the
 * production database answering HTTP 402 from 2026-11-17 until the period
 * reset. Each worker's interval is therefore configurable, and `0` turns that
 * worker off entirely: no timer, no query, no wake-up.
 *
 * An unparseable or negative value falls back to the default and warns rather
 * than silently disabling a worker — a typo must not stop reminders going out.
 */
export function pollMinutes(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;

  const minutes = Number(raw);
  if (!Number.isFinite(minutes) || minutes < 0) {
    console.warn(
      `[config] Invalid poll interval ${JSON.stringify(raw)} — falling back to ${fallback} minutes`
    );
    return fallback;
  }

  return minutes;
}
