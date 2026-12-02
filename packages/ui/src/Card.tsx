import React from "react";

interface CardProps {
  /** Already-translated. Omit for a bare surface. */
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Sits opposite the title — a link, a button, a filter. */
  action?: React.ReactNode;
  children?: React.ReactNode;
  /** Drop the body padding when the card holds a table that draws its own. */
  flush?: boolean;
  className?: string;
  bodyClassName?: string;
}

/** The one card. → design handoff §9 F-7, which found two card systems across the portals. */
export function Card({
  title,
  subtitle,
  action,
  children,
  flush = false,
  className = "",
  bodyClassName = "",
}: CardProps) {
  const hasHeader = Boolean(title || subtitle || action);

  return (
    <section
      className={[
        "overflow-hidden rounded-2xl border border-line/10 bg-surface",
        className,
      ].join(" ")}
    >
      {hasHeader && (
        <header
          className={[
            "flex items-start justify-between gap-4 px-5 pt-4",
            children ? "pb-3" : "pb-4",
          ].join(" ")}
        >
          <div className="min-w-0">
            {title && (
              <h2 className="truncate text-base font-semibold text-ink">{title}</h2>
            )}
            {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children && (
        <div className={[flush ? "" : "px-5 pb-5", bodyClassName].join(" ")}>
          {children}
        </div>
      )}
    </section>
  );
}
