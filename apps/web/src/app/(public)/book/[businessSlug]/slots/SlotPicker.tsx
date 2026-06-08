"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { TimeSlotGrid } from "@bookit/ui";
import type { AvailableSlot } from "@bookit/types";
import { getMonthGrid, formatDateLocal } from "@bookit/utils";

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
      <div className="flex flex-col items-center text-center py-12 px-4">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-50">
          <svg className="h-8 w-8 text-amber-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-gray-800">{t.noStaffForSlots}</h3>
        <p className="mt-2 text-sm text-gray-500 max-w-xs leading-relaxed">
          {t.noStaffForSlotsDesc}
        </p>
        <a
          href={`/book/${businessSlug}`}
          className="mt-5 text-sm text-[#E80819] hover:text-[#E80819] font-medium"
        >
          {t.backToServices}
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Monthly calendar picker */}
      <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
        {/* Month navigation header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <button
            onClick={prevMonth}
            disabled={isPrevDisabled}
            className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            aria-label="Previous month"
          >
            <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <span className="text-sm font-semibold text-gray-800">
            {monthNames[calMonth]} {calYear}
          </span>
          <button
            onClick={nextMonth}
            className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
            aria-label="Next month"
          >
            <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>

        <div className="px-3 pb-3 pt-2">
          {/* Day-of-week headers */}
          <div className="grid grid-cols-7 mb-1">
            {DAY_HEADER_KEYS.map((key) => (
              <div key={key} className="text-center text-[11px] font-semibold text-gray-400 py-1 uppercase tracking-wide">
                {t[key] ?? key}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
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
                      disabled={isPast}
                      onClick={() => setSelectedDate(dateStr)}
                      className={[
                        'h-9 w-9 flex items-center justify-center rounded-full text-sm font-medium transition-colors',
                        isPast
                          ? 'text-gray-300 cursor-not-allowed'
                          : isSelected
                          ? 'bg-[#E80819] text-white shadow-sm'
                          : isToday
                          ? 'bg-red-50 text-[#E80819] font-bold ring-1 ring-[#E80819]/30'
                          : 'text-gray-700 hover:bg-gray-100',
                      ].join(' ')}
                    >
                      {day.getDate()}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Slot grid — auto-navigates immediately on selection */}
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
    </div>
  );
}
