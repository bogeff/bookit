"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { TimeSlotGrid } from "@bookit/ui";
import type { AvailableSlot } from "@bookit/types";
import { getMonthGrid, formatDateLocal } from "@bookit/utils";
import { BookCard, EmptyState, BookGhostButton } from "@/components/book/ui";
import { glow, shade } from "@/lib/ns";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

interface Props {
  businessSlug: string;
  serviceId: string;
  staffId?: string;
  hasActiveStaff?: boolean;
  customSlots?: string[];
  staffName?: string;
  staffCount?: number;
}

const MONTH_NAMES: Record<string, string[]> = {
  mk: ['Јануари', 'Февруари', 'Март', 'Април', 'Мај', 'Јуни', 'Јули', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  sq: ['Janar', 'Shkurt', 'Mars', 'Prill', 'Maj', 'Qershor', 'Korrik', 'Gusht', 'Shtator', 'Tetor', 'Nëntor', 'Dhjetor'],
};

// Mon-first week day header keys
const DAY_HEADER_KEYS = ['dayMon', 'dayTue', 'dayWed', 'dayThu', 'dayFri', 'daySat', 'daySun'];

function buildCustomSlotObjects(
  times: string[],
  selectedDate: string,
  staffId: string,
  staffName: string,
): AvailableSlot[] {
  const now = new Date();
  return times.flatMap((time) => {
    const clean = time.trim();
    if (!clean) return [];
    const parts = clean.split(":");
    if (parts.length < 2 || parts.length > 3) return [];
    const normalised = parts.length === 2 ? `${clean}:00` : clean;
    const start = new Date(`${selectedDate}T${normalised}`);
    if (isNaN(start.getTime()) || start <= now) return [];
    return [{ start: start.toISOString(), end: start.toISOString(), staffId, staffName }];
  });
}

export function SlotPicker({ businessSlug, serviceId, staffId, hasActiveStaff = true, customSlots, staffName, staffCount = 0 }: Props) {
  const router = useRouter();
  const { t, lang } = useLanguage();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = formatDateLocal(today);

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [loading, setLoading] = useState(false);

  const isCustomMode = customSlots && customSlots.length > 0;

  useEffect(() => {
    setSelectedSlot(null);

    if (isCustomMode) {
      setSlots(buildCustomSlotObjects(customSlots, selectedDate, staffId ?? "", staffName ?? ""));
      return;
    }

    if (!hasActiveStaff) return;
    setLoading(true);

    const params = new URLSearchParams({ serviceId, date: selectedDate });
    if (staffId) params.set("staffId", staffId);

    fetch(`${API_URL}/api/v1/public/businesses/${businessSlug}/availability?${params}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          const now = new Date();
          const seen = new Set<string>();
          const unique = (json.data as AvailableSlot[]).filter((s) => {
            if (new Date(s.start) <= now) return false;
            if (seen.has(s.start)) return false;
            seen.add(s.start);
            return true;
          });
          setSlots(unique);
        } else {
          setSlots([]);
        }
      })
      .catch(() => setSlots([]))
      .finally(() => setLoading(false));
  }, [selectedDate, businessSlug, serviceId, staffId, hasActiveStaff, isCustomMode]);

  function navigateToConfirm(slot: AvailableSlot) {
    const qs = new URLSearchParams({
      serviceId,
      staffId: slot.staffId,
      startTime: slot.start,
      staffName: slot.staffName,
    });
    router.push(`/book/${businessSlug}/confirm?${qs.toString()}`);
  }

  function prevMonth() {
    if (calMonth === 0) { setCalYear((y) => y - 1); setCalMonth(11); }
    else setCalMonth((m) => m - 1);
  }
  function nextMonth() {
    if (calMonth === 11) { setCalYear((y) => y + 1); setCalMonth(0); }
    else setCalMonth((m) => m + 1);
  }

  const weeks = getMonthGrid(calYear, calMonth);
  const monthNames = MONTH_NAMES[lang] ?? MONTH_NAMES.en;
  const isPrevDisabled = calYear < today.getFullYear() ||
    (calYear === today.getFullYear() && calMonth <= today.getMonth());

  if (!hasActiveStaff) {
    return (
      <>
        <EmptyState title={t.noStaffForSlots}>{t.noStaffForSlotsDesc}</EmptyState>
        <div className="flex justify-center">
          <BookGhostButton onClick={() => router.push(`/book/${businessSlug}`)}>
            {t.backToServices}
          </BookGhostButton>
        </div>
      </>
    );
  }

  return (
    <div className="space-y-5">
      {/* ── Month calendar ───────────────────────────────────────────────── */}
      <BookCard padded={false} className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line/[.07] px-3 py-3">
          <button
            type="button"
            onClick={prevMonth}
            disabled={isPrevDisabled}
            className="grid h-9 w-9 place-items-center rounded-[11px] border border-line/[.12] text-ink-2 transition-colors hover:border-line/30 hover:text-ink disabled:cursor-not-allowed disabled:opacity-25"
            aria-label="Previous month"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <span className="font-jetbrains text-[13px] font-semibold uppercase tracking-[.08em] text-ink">
            {monthNames[calMonth]} {calYear}
          </span>
          <button
            type="button"
            onClick={nextMonth}
            className="grid h-9 w-9 place-items-center rounded-[11px] border border-line/[.12] text-ink-2 transition-colors hover:border-line/30 hover:text-ink"
            aria-label="Next month"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>

        <div className="px-2.5 pb-3 pt-2.5 sm:px-3">
          <div className="mb-1 grid grid-cols-7">
            {DAY_HEADER_KEYS.map((key) => (
              <div
                key={key}
                className="py-1 text-center font-jetbrains text-[10.5px] font-semibold uppercase tracking-[.1em] text-ghost"
              >
                {t[key] ?? key}
              </div>
            ))}
          </div>

          {weeks.map((week, wi) => (
            <div key={wi} className="grid grid-cols-7">
              {week.map((day, di) => {
                if (!day) return <div key={di} className="h-10" />;

                const dateStr = formatDateLocal(day);
                const isPast = day < today;
                const isSelected = dateStr === selectedDate;
                const isToday = dateStr === todayStr;

                return (
                  <div key={di} className="flex items-center justify-center p-0.5">
                    <button
                      type="button"
                      disabled={isPast}
                      onClick={() => setSelectedDate(dateStr)}
                      aria-current={isSelected ? "date" : undefined}
                      className={[
                        "grid h-9 w-9 place-items-center rounded-full font-jetbrains text-[13px] font-semibold transition-colors",
                        isPast
                          ? "cursor-not-allowed text-ghost/50"
                          : isSelected
                            ? "bg-brand text-white"
                            : isToday
                              ? "border border-[rgb(255_74_87/.4)] text-accent"
                              : "text-ink-2 hover:bg-line/[.06] hover:text-ink",
                      ].join(" ")}
                      style={isSelected ? { boxShadow: `0 0 18px ${glow(0.6)}` } : undefined}
                    >
                      {day.getDate()}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </BookCard>

      {/* ── Slot grid — navigates as soon as a time is chosen ─────────────── */}
      <BookCard>
        <h3 className="ns-eyebrow mb-4">{t.chooseTime ?? t.stepTime ?? "Time"}</h3>
        <TimeSlotGrid
          slots={slots}
          selectedSlot={selectedSlot}
          onSelect={(slot) => {
            setSelectedSlot(slot);
            if (slot) navigateToConfirm(slot);
          }}
          loading={loading}
          emptyMessage={t.noAvailableSlots}
        />
        {staffCount > 1 && staffName && (
          <p
            className="mt-4 rounded-[12px] border border-line/[.08] px-3.5 py-2.5 text-xs text-faint"
            style={{ boxShadow: `inset 0 1px 0 ${shade(0.2)}` }}
          >
            {staffName}
          </p>
        )}
      </BookCard>
    </div>
  );
}
