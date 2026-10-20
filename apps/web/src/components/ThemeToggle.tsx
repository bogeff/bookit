"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/contexts/ThemeContext";

const SUN_PATH =
  "M12 3v1.5M12 19.5V21M4.22 4.22l1.06 1.06M18.72 18.72l1.06 1.06M3 12h1.5M19.5 12H21M4.22 19.78l1.06-1.06M18.72 5.28l1.06-1.06M16 12a4 4 0 11-8 0 4 4 0 018 0z";
const MOON_PATH = "M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z";

function Icon({ d, className }: { d: string; className: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden="true">
      <path d={d} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Light/dark switch. `pill` is the 60×32 sliding switch; `icon` is the 40×40
 * button used where the header is tight. The knob and icon states are driven
 * by the `dark` class on <html> (not React state) so they are already correct
 * on first paint, before the stored choice has been read.
 */
export function ThemeToggle({ variant = "pill", className = "" }: { variant?: "pill" | "icon"; className?: string }) {
  const { scope, mode, toggle } = useTheme();
  const { t } = useLanguage();

  if (!scope) return null;

  const lightLabel = t.lightMode ?? "Light mode";
  const darkLabel = t.darkMode ?? "Dark mode";
  // The control is named for what clicking it switches to
  const actionLabel = mode === "light" ? darkLabel : lightLabel;

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={actionLabel}
        title={actionLabel}
        className={`grid h-10 w-10 flex-none place-items-center rounded-[11px] border border-line/[.14] text-ink ${className}`}
      >
        <Icon d={SUN_PATH} className="hidden h-[18px] w-[18px] dark:block" />
        <Icon d={MOON_PATH} className="block h-[18px] w-[18px] dark:hidden" />
      </button>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={mode === "light"}
      aria-label={lightLabel}
      title={actionLabel}
      onClick={toggle}
      className={`relative flex h-8 w-[60px] flex-none items-center rounded-full border border-line/[.12] bg-line/[.02] p-[3px] transition-colors hover:border-line/30 ${className}`}
    >
      <span
        className="absolute left-[3px] top-[3px] h-6 w-[26px] translate-x-0 rounded-full bg-brand shadow-[0_0_14px_rgb(232_8_25/calc(.55*var(--ns-glow)))] transition-transform duration-[350ms] ease-ns dark:translate-x-[26px]"
        aria-hidden="true"
      />
      <span className="relative grid h-6 flex-1 place-items-center text-white transition-colors duration-300 dark:text-subtle">
        <Icon d={SUN_PATH} className="h-3.5 w-3.5" />
      </span>
      <span className="relative grid h-6 flex-1 place-items-center text-subtle transition-colors duration-300 dark:text-white">
        <Icon d={MOON_PATH} className="h-3.5 w-3.5" />
      </span>
    </button>
  );
}
