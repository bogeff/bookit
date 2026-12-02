import React from "react";

interface SkeletonProps {
  className?: string;
}

/** One shimmering block. Compose these into a screen's loading shape. */
export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={["animate-pulse rounded-md bg-line/[.08]", className].join(" ")}
    />
  );
}

interface SkeletonTableProps {
  rows?: number;
  columns?: number;
  /** Announced to assistive tech while the rows are placeholders. */
  label?: string;
}

export function SkeletonTable({ rows = 6, columns = 4, label }: SkeletonTableProps) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="flex flex-col gap-3 p-4">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4">
          {Array.from({ length: columns }).map((_, c) => (
            <Skeleton key={c} className={c === 0 ? "h-4 flex-[2]" : "h-4 flex-1"} />
          ))}
        </div>
      ))}
    </div>
  );
}
