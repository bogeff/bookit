"use client";

import React from "react";
import { glow, shade } from "@/lib/ns";

/**
 * Night Shift primitives for the public booking flow.
 *
 * The booking flow deliberately does NOT use `Button` / `Input` from
 * `@bookit/ui`: those are shared with the client portal, which is still on the
 * old light styling (Backlog FEAT-28). Restyling them here would change 16
 * un-redesigned call sites at once. These local equivalents keep the same
 * shapes and props so swapping back is mechanical once the portal lands.
 */

/* ── Card ─────────────────────────────────────────────────────────────────── */

/** A Night Shift surface card: token gradient, hairline border, soft shadow. */
export function BookCard({
  children,
  className = "",
  padded = true,
}: {
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <div
      className={`rounded-[20px] border border-line/10 bg-[linear-gradient(180deg,rgb(var(--ns-surface-hi)),rgb(var(--ns-surface-lo)))] ${
        padded ? "p-5 sm:p-6" : ""
      } ${className}`}
      style={{ boxShadow: `0 24px 60px -32px ${shade(0.85)}` }}
    >
      {children}
    </div>
  );
}

/* ── Buttons ──────────────────────────────────────────────────────────────── */

/** Primary red action. `loading` shows a spinner and disables the button. */
export function BookButton({
  children,
  loading = false,
  disabled,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`ns-btn-primary inline-flex h-12 items-center justify-center gap-2 rounded-[13px] px-5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}

/** Quiet secondary action — a hairline button on the card surface. */
export function BookGhostButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-[12px] border border-line/[.14] px-4 text-sm font-semibold text-ink-2 transition-colors hover:border-line/30 hover:text-ink disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      {children}
    </button>
  );
}

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} fill="none" viewBox="0 0 24 24" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
    </svg>
  );
}

/* ── Field ────────────────────────────────────────────────────────────────── */

/** Labelled input on the `field` token, with a hint and an error slot. */
export function BookField({
  label,
  hint,
  error,
  id,
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  hint?: string;
  error?: string;
}) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, "-");
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-[13px] font-semibold text-ink-3">
          {label}
        </label>
      )}
      <input
        id={inputId}
        {...props}
        aria-invalid={error ? true : undefined}
        className={`h-12 w-full rounded-[12px] border bg-field px-3.5 text-[15px] text-ink outline-none transition-colors focus:border-brand/60 disabled:cursor-not-allowed disabled:opacity-50 ${
          error ? "border-danger/60" : "border-line/[.14] hover:border-line/25"
        } ${className}`}
      />
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : (
        hint && <p className="text-xs text-faint">{hint}</p>
      )}
    </div>
  );
}

/* ── Messages ─────────────────────────────────────────────────────────────── */

export function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-[12px] border border-[rgb(255_74_87/.3)] px-3.5 py-2.5 text-sm text-danger"
      style={{ background: glow(0.09) }}
    >
      {children}
    </div>
  );
}

export function NoticeBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-[12px] border border-[rgb(var(--ns-warn-dot)/.28)] bg-[rgb(var(--ns-warn-dot)/.1)] px-3.5 py-3">
      <svg className="mt-0.5 h-4 w-4 flex-none text-warn-dot" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <p className="text-sm text-warn">{children}</p>
    </div>
  );
}

/* ── Navigation ───────────────────────────────────────────────────────────── */

/** "← Label" back link, used at the top of the slot and confirm steps. */
export function BackLink({
  href,
  onClick,
  children,
}: {
  href?: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  const className =
    "group inline-flex max-w-full items-center gap-2 text-sm font-semibold text-muted transition-colors hover:text-ink";
  const body = (
    <>
      <span className="grid h-7 w-7 flex-none place-items-center rounded-full border border-line/[.14] text-ink transition-colors group-hover:border-line/30">
        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M15 19l-7-7 7-7" />
        </svg>
      </span>
      <span className="truncate">{children}</span>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {body}
      </button>
    );
  }
  return (
    <a href={href} className={className}>
      {body}
    </a>
  );
}

/* ── Empty state ──────────────────────────────────────────────────────────── */

/** Centred icon + title + copy, used for closures, no services and no staff. */
export function EmptyState({
  title,
  children,
  action,
  tone = "warn",
}: {
  title?: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  tone?: "warn" | "danger";
}) {
  const ring =
    tone === "danger"
      ? "border-[rgb(255_74_87/.26)] text-accent"
      : "border-[rgb(var(--ns-warn-dot)/.28)] text-warn-dot";

  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div
        className={`mb-6 grid h-20 w-20 place-items-center rounded-full border ${ring}`}
        style={{ background: tone === "danger" ? glow(0.08) : "rgb(var(--ns-warn-dot) / .08)" }}
      >
        <svg className="h-9 w-9" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5"
          />
        </svg>
      </div>
      {title && <h2 className="text-xl font-extrabold tracking-[-0.02em] text-ink">{title}</h2>}
      {children && <div className="mt-2.5 max-w-sm text-sm leading-relaxed text-muted">{children}</div>}
      {action && <div className="mt-7">{action}</div>}
    </div>
  );
}

/* ── Phone call-to-action ─────────────────────────────────────────────────── */

export function CallButton({ phone, label }: { phone: string; label: string }) {
  return (
    <a
      href={`tel:${phone}`}
      className="inline-flex h-12 items-center gap-2.5 rounded-[13px] border border-[rgb(var(--ns-ok-dot)/.32)] bg-[rgb(var(--ns-ok-dot)/.1)] px-5 text-sm font-bold text-ok transition-colors hover:bg-[rgb(var(--ns-ok-dot)/.16)]"
    >
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z"
        />
      </svg>
      {label}
    </a>
  );
}
