"use client";
import React, { useEffect } from "react";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  width?: "sm" | "md";
}

const widthClasses = { sm: "w-80", md: "w-96 sm:w-[420px]" };

export function Drawer({ open, onClose, title, children, width = "md" }: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  // `inert` is typed as a boolean by React 19's types and is unknown to React
  // 18's; this package and the web app pin different ones, so the attribute is
  // spread through a cast that satisfies both.
  const inertWhenClosed = (open ? {} : { inert: "" }) as React.HTMLAttributes<HTMLDivElement>;

  return (
    <>
      {/* Backdrop */}
      <div
        className={[
          "fixed inset-0 z-40 bg-black/40 transition-opacity duration-200",
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none",
        ].join(" ")}
        onClick={onClose}
        aria-hidden
      />

      {/* Panel
          Stays mounted so it can slide, but a closed drawer must not be a
          dialog: it was translated off-screen while keeping role="dialog", so
          any `[role=dialog]` lookup found it first and assistive tech was told
          a dialog was open when none was. `aria-hidden` takes it out of the
          accessibility tree and `inert` out of the focus order.
          → Backlog FEAT-29 */}
      <div
        role="dialog"
        aria-modal={open}
        aria-hidden={!open}
        {...inertWhenClosed}
        aria-labelledby={title && open ? "drawer-title" : undefined}
        className={[
          "fixed right-0 top-0 z-50 flex h-full flex-col bg-surface text-ink shadow-2xl transition-transform duration-200",
          widthClasses[width],
          open ? "translate-x-0" : "translate-x-full",
        ].join(" ")}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line/15 px-5 py-4 shrink-0">
          {title && (
            <h2 id="drawer-title" className="text-sm font-semibold text-ink">
              {title}
            </h2>
          )}
          <button
            onClick={onClose}
            className="ml-auto text-faint hover:text-ink-2 transition-colors"
            aria-label="Close"
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </>
  );
}
