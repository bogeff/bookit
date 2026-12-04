import React from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, id, className = "", ...props }: InputProps) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, "-");

  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-ink-2">
          {label}
        </label>
      )}
      <input
        id={inputId}
        {...props}
        className={[
          "w-full rounded-lg border px-3 py-2 text-sm shadow-sm",
          "placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-offset-0",
          error
            ? "border-danger/50 focus:ring-danger"
            : "border-line/25 focus:ring-brand",
          "disabled:bg-well disabled:text-muted",
          className,
        ].join(" ")}
      />
      {error && <p className="text-xs text-danger">{error}</p>}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}
