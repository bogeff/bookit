"use client";
import React from "react";
import { toothQuadrant, toothPosition, type ToothSurface } from "@bookit/utils";

// ─────────────────────────────────────────────────────────────────────────────
// The tooth cross — the conventional five-region surface diagram a dentist
// marks on, viewed from the occlusal plane.
//
// This is what dentists chart on, and it is why the data model stores
// `surfaces: string[]` rather than geometry. A 3D model would make the common
// action — mark two surfaces and move on — slower, and it would need per-tooth
// assets to say nothing the five regions do not already say.
//
// **Mesial and distal are mirrored by quadrant, and that is not cosmetic.**
// Mesial means "toward the midline". The midline runs down the centre of the
// chart, so for a tooth on the chart's left (quadrants 1, 4, 5, 8 — the
// patient's right) mesial faces *right*, and for one on the chart's right it
// faces *left*. A diagram that always drew M on the left would be wrong for
// half the mouth, and `MOD` would name the wrong restoration — exactly the
// class of orientation bug that is invisible until somebody treats the wrong
// surface. Every region is also labelled with its letter, so the reading never
// depends on knowing the convention.
//
// → brain/03-Architecture/Dental-Chart-Specification.md §4
// ─────────────────────────────────────────────────────────────────────────────

/** Regions in the diagram, before mesial/distal are assigned to a side. */
type Side = "top" | "right" | "bottom" | "left" | "center";

const POLYGONS: Record<Side, string> = {
  top: "10,10 110,10 80,40 40,40",
  right: "110,10 110,110 80,80 80,40",
  bottom: "10,110 110,110 80,80 40,80",
  left: "10,10 10,110 40,80 40,40",
  center: "40,40 80,40 80,80 40,80",
};

/** Where a region's label sits. */
const LABEL_AT: Record<Side, [number, number]> = {
  top: [60, 29],
  right: [96, 64],
  bottom: [60, 101],
  left: [24, 64],
  center: [60, 64],
};

/**
 * Quadrants whose teeth are drawn on the chart's left — the patient's right.
 * For these, mesial (toward the midline) faces right.
 */
const PATIENT_RIGHT_QUADRANTS = new Set([1, 4, 5, 8]);

/**
 * The occlusal surface of a posterior tooth is the chewing surface; an anterior
 * tooth has an incisal edge instead. Positions 1–3 are the incisors and canine
 * in both dentitions, 4 upward are premolars and molars.
 */
export function centreSurface(toothCode: string): ToothSurface {
  const position = toothPosition(toothCode);
  return position !== null && position <= 3 ? "I" : "O";
}

/** Which surface each region of the diagram represents, for this tooth. */
export function surfaceLayout(toothCode: string): Record<Side, ToothSurface> {
  const quadrant = toothQuadrant(toothCode);
  const mesialOnRight = quadrant !== null && PATIENT_RIGHT_QUADRANTS.has(quadrant);
  return {
    top: "B",
    bottom: "L",
    right: mesialOnRight ? "M" : "D",
    left: mesialOnRight ? "D" : "M",
    center: centreSurface(toothCode),
  };
}

const SURFACE_NAMES: Record<ToothSurface, string> = {
  M: "Mesial",
  O: "Occlusal",
  D: "Distal",
  B: "Buccal",
  L: "Lingual",
  I: "Incisal",
};

export interface ToothSurfaceDiagramProps {
  /** FDI code — drives the mesial/distal mirroring and the centre surface. */
  toothCode: string;
  /** Surfaces currently marked. */
  selected?: readonly string[];
  /** Called with the surface letter when a region is clicked. Omit for read-only. */
  onToggleSurface?: (surface: ToothSurface) => void;
  /** Pixel size of the square. */
  size?: number;
}

export function ToothSurfaceDiagram({
  toothCode,
  selected = [],
  onToggleSurface,
  size = 160,
}: ToothSurfaceDiagramProps) {
  const layout = surfaceLayout(toothCode);
  const marked = new Set(selected);
  const interactive = Boolean(onToggleSurface);

  const sides: Side[] = ["top", "right", "bottom", "left", "center"];

  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      role="group"
      aria-label={`Surfaces of tooth ${toothCode}`}
      className="select-none"
    >
      {sides.map((side) => {
        const surface = layout[side];
        const isOn = marked.has(surface);
        const Shape = interactive ? "polygon" : "polygon";
        return (
          <g key={side}>
            <Shape
              points={POLYGONS[side]}
              className={[
                isOn ? "fill-brand" : "fill-field",
                "stroke-ink/30",
                interactive ? "cursor-pointer hover:stroke-brand" : "",
              ].join(" ")}
              strokeWidth={1.5}
              {...(interactive
                ? {
                    role: "checkbox",
                    tabIndex: 0,
                    "aria-checked": isOn,
                    "aria-label": `${SURFACE_NAMES[surface]} (${surface})`,
                    onClick: () => onToggleSurface!(surface),
                    onKeyDown: (e: React.KeyboardEvent) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onToggleSurface!(surface);
                      }
                    },
                  }
                : { "aria-hidden": true })}
            />
            <text
              x={LABEL_AT[side][0]}
              y={LABEL_AT[side][1]}
              textAnchor="middle"
              fontSize={13}
              fontWeight={600}
              className={isOn ? "fill-white" : "fill-muted"}
              pointerEvents="none"
            >
              {surface}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
