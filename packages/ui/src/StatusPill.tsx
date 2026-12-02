import React from "react";
import type { BookingStatus, BusinessStatus } from "@bookit/types";

/**
 * The one status vocabulary for both portals.
 *
 * Labels are NOT baked in: every caller passes already-translated text, because
 * the portals ship in mk/en/sq and a hardcoded English string in a shared
 * package is a translation bug that no locale switch can reach.
 */
export type StatusTone = "neutral" | "ok" | "warn" | "danger" | "info";

interface StatusPillProps {
  tone?: StatusTone;
  /** A leading dot. Off for pills that name a thing rather than a state (a plan name). */
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}

const toneClasses: Record<StatusTone, string> = {
  neutral: "bg-line/[.06] text-muted",
  ok: "bg-ok/10 text-ok",
  warn: "bg-warn/10 text-warn",
  danger: "bg-danger/10 text-danger",
  info: "bg-link/10 text-link",
};

const dotClasses: Record<StatusTone, string> = {
  neutral: "bg-faint",
  ok: "bg-ok-dot",
  warn: "bg-warn-dot",
  danger: "bg-danger",
  info: "bg-link",
};

export function StatusPill({
  tone = "neutral",
  dot = true,
  children,
  className = "",
}: StatusPillProps) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5",
        "text-xs font-medium whitespace-nowrap",
        toneClasses[tone],
        className,
      ].join(" ")}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={["h-1.5 w-1.5 shrink-0 rounded-full", dotClasses[tone]].join(" ")}
        />
      )}
      {children}
    </span>
  );
}

/** Tone only — the label is the caller's, translated. */
export const bookingStatusTone: Record<BookingStatus, StatusTone> = {
  pending: "warn",
  confirmed: "ok",
  cancelled: "neutral",
  no_show: "danger",
  completed: "ok",
};

export const businessStatusTone: Record<BusinessStatus, StatusTone> = {
  pending: "warn",
  approved: "ok",
  suspended: "danger",
};
