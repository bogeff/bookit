import { describe, it, expect } from "vitest";
import {
  PERMANENT_TEETH,
  PRIMARY_TEETH,
  ALL_TEETH,
  UPPER_PERMANENT,
  LOWER_PERMANENT,
  UPPER_PRIMARY,
  LOWER_PRIMARY,
  isValidToothCode,
  isPrimaryTooth,
  toothQuadrant,
  toothPosition,
  formatSurfaces,
  foldTooth,
  chartAsOf,
  type ToothEventLike,
} from "./tooth";

// ── FDI / ISO 3950 identity ──────────────────────────────────────────────────

describe("tooth codes", () => {
  it("has 32 permanent teeth, quadrants 1-4, eight each", () => {
    expect(PERMANENT_TEETH).toHaveLength(32);
    expect(PERMANENT_TEETH).toContain("11");
    expect(PERMANENT_TEETH).toContain("18");
    expect(PERMANENT_TEETH).toContain("48");
    expect(PERMANENT_TEETH).not.toContain("19"); // no ninth position
    expect(PERMANENT_TEETH).not.toContain("10"); // no zeroth position
  });

  it("has 20 primary teeth, quadrants 5-8, five each", () => {
    expect(PRIMARY_TEETH).toHaveLength(20);
    expect(PRIMARY_TEETH).toContain("51");
    expect(PRIMARY_TEETH).toContain("85");
    expect(PRIMARY_TEETH).not.toContain("56"); // no sixth primary position
  });

  it("covers 52 teeth in total with no overlap", () => {
    expect(ALL_TEETH).toHaveLength(52);
    expect(new Set(ALL_TEETH).size).toBe(52);
  });

  it("rejects codes that are not FDI", () => {
    expect(isValidToothCode("1")).toBe(false); // single digit — Universal, not FDI
    expect(isValidToothCode("30")).toBe(false); // no position 0
    expect(isValidToothCode("91")).toBe(false); // no quadrant 9
    expect(isValidToothCode("49")).toBe(false); // no ninth position
    expect(isValidToothCode("")).toBe(false);
    expect(isValidToothCode("46s")).toBe(false); // the supernumerary convention is not ours
  });

  it("accepts '32', which is exactly why schemes must not be mixed", () => {
    // "32" is valid in BOTH notations and means different teeth in each: the
    // lower-left second incisor in FDI, the lower-right third molar in US
    // Universal. No validator can catch that confusion — it has to be prevented
    // by never accepting Universal input at all.
    expect(isValidToothCode("32")).toBe(true);
    expect(toothQuadrant("32")).toBe(3);
    expect(toothPosition("32")).toBe(2);
  });

  it("accepts a valid permanent and primary code", () => {
    expect(isValidToothCode("46")).toBe(true);
    expect(isValidToothCode("61")).toBe(true);
  });

  it("tells primary from permanent", () => {
    expect(isPrimaryTooth("61")).toBe(true);
    expect(isPrimaryTooth("46")).toBe(false);
  });

  it("reads the quadrant and position", () => {
    expect(toothQuadrant("46")).toBe(4);
    expect(toothPosition("46")).toBe(6);
    expect(toothQuadrant("nope")).toBeNull();
    expect(toothPosition("nope")).toBeNull();
  });
});

// ── Arch order: the dentist's view ───────────────────────────────────────────
//
// The patient's RIGHT renders on the LEFT of the chart. These are the
// assertions that catch a mirrored chart, which is otherwise invisible until
// someone treats the wrong tooth.

describe("arch order", () => {
  it("puts the patient's right first on the upper arch", () => {
    expect([...UPPER_PERMANENT]).toEqual([
      "18", "17", "16", "15", "14", "13", "12", "11",
      "21", "22", "23", "24", "25", "26", "27", "28",
    ]);
  });

  it("puts the patient's right first on the lower arch", () => {
    expect([...LOWER_PERMANENT]).toEqual([
      "48", "47", "46", "45", "44", "43", "42", "41",
      "31", "32", "33", "34", "35", "36", "37", "38",
    ]);
  });

  it("orders the primary arches the same way", () => {
    expect([...UPPER_PRIMARY]).toEqual(["55", "54", "53", "52", "51", "61", "62", "63", "64", "65"]);
    expect([...LOWER_PRIMARY]).toEqual(["85", "84", "83", "82", "81", "71", "72", "73", "74", "75"]);
  });

  it("runs inward to the midline, then outward again", () => {
    // Position 1 is the midline. Both arches must meet at 1 in the centre.
    expect(UPPER_PERMANENT[7]).toBe("11");
    expect(UPPER_PERMANENT[8]).toBe("21");
    expect(LOWER_PERMANENT[7]).toBe("41");
    expect(LOWER_PERMANENT[8]).toBe("31");
  });
});

describe("formatSurfaces", () => {
  it("renders in the conventional order, not the input order", () => {
    expect(formatSurfaces(["D", "O"])).toBe("OD");
    expect(formatSurfaces(["O", "D"])).toBe("OD");
  });

  it("renders a single surface and an empty set", () => {
    expect(formatSurfaces(["M"])).toBe("M");
    expect(formatSurfaces([])).toBe("");
  });

  it("drops anything that is not a surface", () => {
    expect(formatSurfaces(["O", "Z", "D"])).toBe("OD");
  });
});

// ── The fold ─────────────────────────────────────────────────────────────────

const at = (iso: string) => new Date(iso);

function ev(partial: Partial<ToothEventLike> = {}): ToothEventLike {
  return {
    toothCode: "46",
    surfaces: [],
    eventType: "caries",
    state: "finding",
    performedAt: at("2026-09-01T10:00:00.000Z"),
    recordedAt: at("2026-09-01T10:00:00.000Z"),
    staffId: "staff-1",
    ...partial,
  };
}

describe("foldTooth", () => {
  it("counts findings, planned and completed separately", () => {
    const s = foldTooth([
      ev({ state: "finding" }),
      ev({ state: "planned", eventType: "filling" }),
      ev({ state: "done_here", eventType: "filling" }),
    ]);
    expect(s.counts).toEqual({ findings: 1, planned: 1, completed: 1 });
  });

  it("excludes a resolved finding from the standing conditions", () => {
    // Caries that has been filled is history, not a current condition — but it
    // stays in the event log, which is the point of folding rather than storing.
    const s = foldTooth([ev({ state: "resolved" }), ev({ state: "done_here", eventType: "filling" })]);
    expect(s.conditions.map((c) => c.eventType)).toEqual(["filling"]);
  });

  it("ignores a superseded event entirely", () => {
    // A correction supersedes rather than edits. The superseded row must not
    // count, or a corrected mistake would still show on the chart.
    const s = foldTooth([
      ev({ eventType: "caries", state: "finding", supersededById: "later-event" }),
      ev({ eventType: "filling", state: "done_here" }),
    ]);
    expect(s.conditions.map((c) => c.eventType)).toEqual(["filling"]);
    expect(s.counts.findings).toBe(0);
  });

  it("orders conditions by clinical date, not insertion order", () => {
    const s = foldTooth([
      ev({ eventType: "crown", state: "done_here", performedAt: at("2026-09-20T09:00:00.000Z") }),
      ev({ eventType: "root_canal", state: "done_here", performedAt: at("2026-09-10T09:00:00.000Z") }),
    ]);
    expect(s.conditions.map((c) => c.eventType)).toEqual(["root_canal", "crown"]);
  });

  // ── Presence ───────────────────────────────────────────────────────────────

  it("treats a tooth with ordinary work as present", () => {
    expect(foldTooth([ev({ eventType: "filling", state: "done_here" })]).present).toBe(true);
  });

  it("treats an extracted tooth as absent", () => {
    expect(foldTooth([ev({ eventType: "extraction", state: "done_here" })]).present).toBe(false);
  });

  it("treats a pre-existing missing tooth as absent", () => {
    expect(foldTooth([ev({ eventType: "missing", state: "pre_existing" })]).present).toBe(false);
  });

  it("an implant after an extraction restores presence", () => {
    const s = foldTooth([
      ev({ eventType: "extraction", state: "done_here", performedAt: at("2026-03-01T09:00:00.000Z") }),
      ev({ eventType: "implant", state: "done_here", performedAt: at("2026-06-01T09:00:00.000Z") }),
    ]);
    expect(s.present).toBe(true);
  });

  it("an extraction after an implant takes presence away again", () => {
    // A failed implant removed. Order by clinical date has to decide this, which
    // is why presence is folded rather than stored as a flag.
    const s = foldTooth([
      ev({ eventType: "implant", state: "done_here", performedAt: at("2026-03-01T09:00:00.000Z") }),
      ev({ eventType: "extraction", state: "done_here", performedAt: at("2026-06-01T09:00:00.000Z") }),
    ]);
    expect(s.present).toBe(false);
  });

  it("a merely PLANNED extraction does not make the tooth absent", () => {
    // The sharpest case in the fold: a plan is not a fact. Treating a planned
    // extraction as absence would show a tooth gone before it was touched.
    const s = foldTooth([ev({ eventType: "extraction", state: "planned" })]);
    expect(s.present).toBe(true);
  });

  it("flags a note, whether as an event or on an event", () => {
    expect(foldTooth([ev({ eventType: "note" })]).hasNote).toBe(true);
    expect(foldTooth([ev({ notes: "sensitive to cold" })]).hasNote).toBe(true);
    expect(foldTooth([ev()]).hasNote).toBe(false);
  });

  it("keeps a note out of the standing conditions", () => {
    expect(foldTooth([ev({ eventType: "note" })]).conditions).toHaveLength(0);
  });
});

// ── Time-travel ──────────────────────────────────────────────────────────────

describe("chartAsOf", () => {
  const history: ToothEventLike[] = [
    ev({
      toothCode: "36",
      eventType: "caries",
      state: "finding",
      performedAt: at("2026-09-02T09:00:00.000Z"),
      recordedAt: at("2026-09-02T09:00:00.000Z"),
    }),
    ev({
      toothCode: "36",
      eventType: "root_canal",
      state: "done_here",
      performedAt: at("2026-09-14T09:00:00.000Z"),
      recordedAt: at("2026-09-14T09:00:00.000Z"),
    }),
    ev({
      toothCode: "36",
      eventType: "filling",
      state: "done_here",
      surfaces: ["O", "D"],
      performedAt: at("2026-09-21T09:00:00.000Z"),
      recordedAt: at("2026-09-21T09:00:00.000Z"),
    }),
    ev({
      toothCode: "11",
      eventType: "crown",
      state: "pre_existing",
      performedAt: at("2024-01-01T09:00:00.000Z"),
      recordedAt: at("2026-09-02T09:00:00.000Z"),
    }),
  ];

  it("groups by tooth and totals the chart", () => {
    const chart = chartAsOf(history);
    expect(Object.keys(chart.teeth).sort()).toEqual(["11", "36"]);
    // completed counts `done_here` only — the root canal and the filling. The
    // pre-existing crown is NOT completed work; see the next test.
    expect(chart.counts).toEqual({ findings: 1, planned: 0, completed: 2 });
  });

  it("does not count pre-existing work as completed", () => {
    // The distinction that earns `done_here` its own state: "we did two things"
    // and "the patient arrived with a crown" must never add up together. A
    // practice that reported inherited work as its own would be misrepresenting
    // both its billing and its liability.
    const chart = chartAsOf(history);
    expect(chart.teeth["11"]!.conditions).toHaveLength(1);
    expect(chart.teeth["11"]!.conditions[0]!.state).toBe("pre_existing");
    expect(chart.teeth["11"]!.counts.completed).toBe(0);
  });

  it("shows the chart as it stood on a past day", () => {
    // On 14 September the filling had not happened yet, so only the root canal
    // counts as completed.
    const chart = chartAsOf(history, at("2026-09-14T23:59:59.000Z"));
    expect(chart.teeth["36"]!.conditions.map((c) => c.eventType)).toEqual(["caries", "root_canal"]);
    expect(chart.counts.completed).toBe(1);
  });

  it("shows an empty chart before anything was recorded", () => {
    const chart = chartAsOf(history, at("2026-01-01T00:00:00.000Z"));
    expect(Object.keys(chart.teeth)).toHaveLength(0);
  });

  it("cuts on recordedAt, not performedAt", () => {
    // The pre-existing crown was placed in 2024 but entered on 2 September. A
    // chart for 1 September must not show it: time-travel asks what we KNEW
    // then, and back-dated work was genuinely not on the chart yet.
    const chart = chartAsOf(history, at("2026-09-01T00:00:00.000Z"));
    expect(chart.teeth["11"]).toBeUndefined();
  });

  it("drops an event whose tooth code is not valid FDI", () => {
    // Rendering a malformed code invites treating the wrong tooth, so the fold
    // refuses to guess. The write path validates; this is the second line.
    const chart = chartAsOf([...history, ev({ toothCode: "99" }), ev({ toothCode: "3" })]);
    expect(Object.keys(chart.teeth).sort()).toEqual(["11", "36"]);
  });

  it("returns an empty chart for a patient with no events", () => {
    expect(chartAsOf([])).toEqual({ teeth: {}, counts: { findings: 0, planned: 0, completed: 0 } });
  });
});
