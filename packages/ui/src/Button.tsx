import React from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

// Night Shift tokens, not gray-*: a token class needs no `dark:` variant because
// the CSS variable behind it flips. `primary` used to paint #F83E5A, which is not
// the brand red (#E80819) used everywhere else. → Backlog IMP-30, handoff §9 F-10.
const variantClasses: Record<Variant, string> = {
  primary:
    "bg-brand text-white hover:bg-brand/90 focus-visible:ring-brand",
  secondary:
    "bg-surface text-ink border border-line/15 hover:bg-line/[.04] focus-visible:ring-brand",
  ghost:
    "bg-transparent text-ink-2 hover:bg-line/[.06] focus-visible:ring-brand",
  danger:
    "bg-danger text-white hover:bg-danger/90 focus-visible:ring-danger",
};

const sizeClasses: Record<Size, string> = {
  sm: "px-3 py-1.5 text-sm",
  md: "px-4 py-2 text-sm",
  lg: "px-6 py-3 text-base",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={[
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
        "transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed",
        variantClasses[variant],
        sizeClasses[size],
        className,
      ].join(" ")}
    >
      {loading && (
        <svg
          className="animate-spin h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v8H4z"
          />
        </svg>
      )}
      {children}
    </button>
  );
}
