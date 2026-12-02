import React from "react";

interface ErrorStateProps {
  /** Already-translated. */
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Wiring this is the point of the component — see the note below. */
  onRetry?: () => void;
  retryLabel?: React.ReactNode;
  className?: string;
}

/**
 * A request failed — which is NOT the same as "there is nothing here".
 *
 * Every portal fetch used to swallow its failure (`.catch(() => [])`) and render
 * zeros, so a two-week production database outage looked to every user like a
 * platform with no businesses and no bookings. A failed fetch renders this, with
 * a retry. → Backlog IMP-41, design handoff §9 F-8.
 */
export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel,
  className = "",
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={[
        "flex flex-col items-center justify-center gap-3 px-6 py-14 text-center",
        className,
      ].join(" ")}
    >
      <div
        aria-hidden="true"
        className="flex h-11 w-11 items-center justify-center rounded-full bg-danger/10"
      >
        <svg
          className="h-5 w-5 text-danger"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M12 8v5" />
          <path d="M12 16.5v.01" />
          <circle cx="12" cy="12" r="9" />
        </svg>
      </div>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && (
        <p className="max-w-sm text-sm text-muted">{description}</p>
      )}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className={[
            "mt-1 rounded-lg border border-line/15 bg-surface px-3 py-1.5",
            "text-sm font-medium text-ink transition-colors hover:bg-line/[.04]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
          ].join(" ")}
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}
