// ─────────────────────────────────────────────────────────────────────────────
// Tooth identity and the dental chart fold.
//
// FDI / ISO 3950 two-digit notation throughout: the first digit is the quadrant,
// the second the position counted from the midline. Codes are handled as the
// code itself ("46", "61") and never as a 0–31 array index, so mixed dentition
// needs no second scheme.
//
// **Never mix FDI with US Universal numbering (1–32).** A mixed record is a
// clinical error, not a display preference.
//
// The chart is append-only: a tooth's state is a fold over its events, never a
// stored column. That is what makes "how did this chart look on 14 September"
// answerable — the same fold with a cut-off. A mutable current-state table
// cannot answer it at any price.
//
// → brain/03-Architecture/Dental-Chart-Specification.md §2, §5
// ─────────────────────────────────────────────────────────────────────────────

// These two unions mirror the `ToothEventType` / `ToothEventState` enums in
// packages/db/prisma/schema.prisma. This package is pure and must not depend on
// @bookit/db, so they are restated here — **they have to move together.**
export type ToothEventType =
  | "caries"
  | "filling"
  | "root_canal"
  | "crown"
  | "bridge_abutment"
  | "bridge_pontic"
  | "implant"
  | "extraction"
  | "missing"
  | "note";

export type ToothEventState =
  | "finding"
  | "planned"
  | "done_here"
  | "pre_existing"
  | "resolved";

// A tooth surface. Two-letter combinations are the conventional notation —
// `["O","D"]` renders "OD", occlusal-distal. ISO 3950's own surface coding was
// not verified, so this vocabulary is app-level and deliberately written down
// rather than implied to be standard.
export type ToothSurface = "M" | "O" | "D" | "B" | "L" | "I";

// **The order matters and is not alphabetical.** Dental notation runs
// mesial → occlusal → distal, then the outer surfaces, which is why `MOD` is the
// standard abbreviation for a mesio-occluso-distal restoration and `OD` (not
// "DO") for an occlusal-distal one. Sorting these any other way produces
// abbreviations a dentist would read as a different restoration.
export const TOOTH_SURFACES: readonly ToothSurface[] = ["M", "O", "D", "B", "L", "I"];

// The minimum an event needs for the fold. The real row has more.
export interface ToothEventLike {
  toothCode: string;
  surfaces: string[];
  eventType: ToothEventType;
  state: ToothEventState;
  /** When it happened clinically. Orders the chart. */
  performedAt: Date;
  /** When it was entered. Drives time-travel — see `chartAsOf`. */
  recordedAt: Date;
  staffId: string;
  notes?: string | null;
  /** Set when a later event corrected this one. Superseded events never count. */
  supersededById?: string | null;
}

// ── Tooth identity ───────────────────────────────────────────────────────────

/** Build the FDI codes for a quadrant: quadrant digit + 1..count. */
function quadrant(q: number, count: number): string[] {
  return Array.from({ length: count }, (_, i) => `${q}${i + 1}`);
}

/** Permanent teeth: quadrants 1–4, eight positions each. 11–18, 21–28, 31–38, 41–48. */
export const PERMANENT_TEETH: readonly string[] = [1, 2, 3, 4].flatMap((q) => quadrant(q, 8));

/** Primary teeth: quadrants 5–8, five positions each. 51–55, 61–65, 71–75, 81–85. */
export const PRIMARY_TEETH: readonly string[] = [5, 6, 7, 8].flatMap((q) => quadrant(q, 5));

export const ALL_TEETH: readonly string[] = [...PERMANENT_TEETH, ...PRIMARY_TEETH];

export function isValidToothCode(code: string): boolean {
  return (ALL_TEETH as string[]).includes(code);
}

export function isPrimaryTooth(code: string): boolean {
  return (PRIMARY_TEETH as string[]).includes(code);
}

/** The quadrant digit, or null for a code that is not valid FDI. */
export function toothQuadrant(code: string): number | null {
  if (!isValidToothCode(code)) return null;
  return Number(code[0]);
}

/** Position from the midline, or null for a code that is not valid FDI. */
export function toothPosition(code: string): number | null {
  if (!isValidToothCode(code)) return null;
  return Number(code[1]);
}

// ── Arch order, for the chart grid ───────────────────────────────────────────
//
// **Dentist's view: the patient's RIGHT appears on the LEFT of the chart.**
// Quadrants 1 and 4 (and 5 and 8) are the patient's right, so they come first
// and run inward toward the midline. Getting this backwards is the classic bug
// in this kind of UI and it stays invisible until somebody treats the wrong
// tooth — which is why the UI must also label the sides, not rely on the reader
// knowing the convention.

const descending = (q: number, count: number) => quadrant(q, count).slice().reverse();

/** 18 17 16 15 14 13 12 11 │ 21 22 23 24 25 26 27 28 */
export const UPPER_PERMANENT: readonly string[] = [...descending(1, 8), ...quadrant(2, 8)];

/** 48 47 46 45 44 43 42 41 │ 31 32 33 34 35 36 37 38 */
export const LOWER_PERMANENT: readonly string[] = [...descending(4, 8), ...quadrant(3, 8)];

/** 55 54 53 52 51 │ 61 62 63 64 65 */
export const UPPER_PRIMARY: readonly string[] = [...descending(5, 5), ...quadrant(6, 5)];

/** 85 84 83 82 81 │ 71 72 73 74 75 */
export const LOWER_PRIMARY: readonly string[] = [...descending(8, 5), ...quadrant(7, 5)];

/** Render a surface set in the conventional order: `["D","O"]` → `"OD"`. */
export function formatSurfaces(surfaces: string[]): string {
  const order = TOOTH_SURFACES as string[];
  return surfaces
    .filter((s) => order.includes(s))
    .slice()
    .sort((a, b) => order.indexOf(a) - order.indexOf(b))
    .join("");
}

// ── The fold ─────────────────────────────────────────────────────────────────

export interface ToothCondition {
  eventType: ToothEventType;
  surfaces: string[];
  state: ToothEventState;
  performedAt: Date;
  staffId: string;
}

export interface ToothState {
  toothCode: string;
  /** False when the tooth is extracted or recorded missing and no implant followed. */
  present: boolean;
  /** Standing items: not superseded, not resolved, not after the cut-off. */
  conditions: ToothCondition[];
  hasNote: boolean;
  counts: { findings: number; planned: number; completed: number };
  lastEventAt: Date | null;
}

/** Event types that mean the tooth is not there. */
const ABSENCE: readonly ToothEventType[] = ["extraction", "missing"];

/**
 * Fold one tooth's events into its state.
 *
 * `asOf` cuts on `recordedAt`, not `performedAt`: time-travel asks "what did we
 * know on that day", and work performed earlier but entered later was genuinely
 * not on the chart yet. The two dates are different facts and the distinction is
 * the whole point of keeping both.
 */
export function foldTooth(
  events: ToothEventLike[],
  options: { asOf?: Date } = {},
): ToothState {
  const { asOf } = options;
  const visible = events
    .filter((e) => !e.supersededById)
    .filter((e) => (asOf ? e.recordedAt.getTime() <= asOf.getTime() : true))
    .slice()
    .sort((a, b) => a.performedAt.getTime() - b.performedAt.getTime());

  const toothCode = events[0]?.toothCode ?? "";

  // Presence: the latest absence versus the latest implant, by clinical date.
  // An implant after an extraction restores presence; an extraction after an
  // implant (a failed implant removed) takes it away again.
  const latest = (match: (e: ToothEventLike) => boolean): number => {
    const hits = visible.filter((e) => match(e) && e.state !== "planned" && e.state !== "finding");
    return hits.length ? hits[hits.length - 1]!.performedAt.getTime() : -Infinity;
  };
  const absentAt = latest((e) => ABSENCE.includes(e.eventType));
  const implantAt = latest((e) => e.eventType === "implant");
  const present = !(absentAt > -Infinity && absentAt >= implantAt);

  const conditions: ToothCondition[] = visible
    .filter((e) => e.state !== "resolved" && e.eventType !== "note")
    .map((e) => ({
      eventType: e.eventType,
      surfaces: e.surfaces,
      state: e.state,
      performedAt: e.performedAt,
      staffId: e.staffId,
    }));

  const counts = {
    findings: visible.filter((e) => e.state === "finding").length,
    planned: visible.filter((e) => e.state === "planned").length,
    completed: visible.filter((e) => e.state === "done_here").length,
  };

  return {
    toothCode,
    present,
    conditions,
    hasNote: visible.some((e) => e.eventType === "note" || (e.notes ?? "") !== ""),
    counts,
    lastEventAt: visible.length ? visible[visible.length - 1]!.performedAt : null,
  };
}

export interface Chart {
  /** Keyed by FDI code. Only teeth with events appear. */
  teeth: Record<string, ToothState>;
  /** Chart-wide totals, for the header. */
  counts: { findings: number; planned: number; completed: number };
}

/**
 * Fold a patient's events into a chart, optionally as it stood on a past date.
 *
 * Events whose `toothCode` is not valid FDI are **dropped rather than guessed
 * at**: a chart that silently renders a malformed code invites treating the
 * wrong tooth. The caller validates on write; this is the second line.
 */
export function chartAsOf(events: ToothEventLike[], asOf?: Date): Chart {
  const byTooth = new Map<string, ToothEventLike[]>();
  for (const e of events) {
    if (!isValidToothCode(e.toothCode)) continue;
    const list = byTooth.get(e.toothCode);
    if (list) list.push(e);
    else byTooth.set(e.toothCode, [e]);
  }

  const teeth: Record<string, ToothState> = {};
  const counts = { findings: 0, planned: 0, completed: 0 };
  for (const [code, list] of byTooth) {
    const state = foldTooth(list, { asOf });
    // A tooth whose every event is after the cut-off is not on the chart yet.
    if (state.lastEventAt === null && state.conditions.length === 0 && !state.hasNote) continue;
    teeth[code] = state;
    counts.findings += state.counts.findings;
    counts.planned += state.counts.planned;
    counts.completed += state.counts.completed;
  }

  return { teeth, counts };
}
