"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import { formatLongDate, formatSkopjeTime } from "@/components/book/dates";
import { shade } from "@/lib/ns";

/**
 * What the customer is about to book, shown above the details form.
 *
 * Client-side so the weekday and month follow the language picker without a
 * reload — the server cannot know the visitor's chosen language, which lives in
 * `LanguageContext`.
 */
export function BookingSummary({
  serviceName,
  staffName,
  startTime,
}: {
  serviceName?: string;
  staffName?: string | null;
  startTime: string;
}) {
  const { t, lang } = useLanguage();

  const rows: Array<{ key: string; icon: string; label: string; value: React.ReactNode }> = [];

  if (serviceName) {
    rows.push({
      key: "service",
      icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2",
      label: t.serviceLabel ?? "Service",
      value: <span className="font-bold text-ink">{serviceName}</span>,
    });
  }

  if (staffName) {
    rows.push({
      key: "staff",
      icon: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
      label: t.chooseStaff ?? "Staff",
      value: <span className="font-semibold text-ink-2">{staffName}</span>,
    });
  }

  rows.push({
    key: "when",
    icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
    label: t.dateLabel ?? "When",
    value: (
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold text-ink-2">{formatLongDate(startTime, lang)}</span>
        <span className="font-jetbrains text-[15px] font-semibold text-accent">
          {formatSkopjeTime(startTime)}
        </span>
      </span>
    ),
  });

  return (
    <div
      className="overflow-hidden rounded-[18px] border border-line/10 bg-[linear-gradient(180deg,rgb(var(--ns-surface-hi)),rgb(var(--ns-surface-lo)))]"
      style={{ boxShadow: `0 20px 50px -30px ${shade(0.85)}` }}
    >
      <dl className="divide-y divide-line/[.06]">
        {rows.map(({ key, icon, label, value }) => (
          <div key={key} className="flex items-start gap-3 px-4 py-3">
            <svg
              className="mt-0.5 h-4 w-4 flex-none text-ghost"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={icon} />
            </svg>
            <dt className="sr-only">{label}</dt>
            <dd className="min-w-0 flex-1 text-sm">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
