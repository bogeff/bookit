import React from "react";

interface EmptyStateProps {
  /** Already-translated. */
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/** Nothing here yet — distinct from ErrorState, which means we could not find out. */
export function EmptyState({
  title,
  description,
  icon,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={[
        "flex flex-col items-center justify-center gap-3 px-6 py-14 text-center",
        className,
      ].join(" ")}
    >
      {icon && (
        <div
          aria-hidden="true"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-line/[.06] text-faint"
        >
          {icon}
        </div>
      )}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && (
        <p className="max-w-sm text-sm text-muted">{description}</p>
      )}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
