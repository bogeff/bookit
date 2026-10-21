"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import { glow } from "@/lib/ns";

/**
 * Three-step progress rail for the booking flow, modelled on the homepage's
 * "How it works" numerals: outlined mono digits that fill red once reached.
 *
 * The steps mirror the routes, not component state:
 *   1 → /book/[slug]                  pick a service (and staff, if several)
 *   2 → /book/[slug]/slots/[service]  pick a date and time
 *   3 → /book/[slug]/confirm          name, phone, OTP or deposit
 */

export type BookingStep = 1 | 2 | 3;

export function BookingSteps({ current }: { current: BookingStep }) {
  const { t } = useLanguage();

  const steps: Array<{ n: BookingStep; label: string }> = [
    { n: 1, label: t.stepService ?? "Service" },
    { n: 2, label: t.stepTime ?? "Time" },
    { n: 3, label: t.stepDetails ?? "Details" },
  ];

  return (
    <ol className="flex items-center gap-2 sm:gap-3" aria-label={t.bookingProgress ?? "Booking progress"}>
      {steps.map(({ n, label }, i) => {
        const done = n < current;
        const active = n === current;
        return (
          <li key={n} className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className={`grid h-7 w-7 flex-none place-items-center rounded-full border font-jetbrains text-[11px] font-semibold ${
                  active
                    ? "border-transparent bg-brand text-white"
                    : done
                      ? "border-[rgb(255_74_87/.45)] text-accent"
                      : "border-line/[.16] text-ghost"
                }`}
                style={active ? { boxShadow: `0 0 16px ${glow(0.7)}` } : undefined}
              >
                {done ? (
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                ) : (
                  n
                )}
              </span>
              <span
                className={`truncate text-[13px] font-semibold ${
                  active ? "text-ink" : done ? "text-muted" : "text-ghost"
                } ${active ? "" : "hidden min-[560px]:block"}`}
              >
                {label}
              </span>
              {active && <span className="sr-only">{t.stepCurrent ?? "current step"}</span>}
            </div>
            {i < steps.length - 1 && (
              <span
                aria-hidden="true"
                className={`h-px min-w-3 flex-1 ${n < current ? "bg-[rgb(255_74_87/.4)]" : "bg-line/[.1]"}`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
