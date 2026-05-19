"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { TimeSlotGrid, Button } from "@bookit/ui";
import type { AvailableSlot } from "@bookit/types";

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

function formatDateInput(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function getNext7Days(): string[] {
  const days: string[] = [];
  const now = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    days.push(formatDateInput(d));
  }
  return days;
}

const DAY_INDEX_KEYS = ["daySun", "dayMon", "dayTue", "dayWed", "dayThu", "dayFri", "daySat"];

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
    // Normalise: accept "HH:MM" or "HH:MM:SS" — nothing else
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
  const { t } = useLanguage();
  const dates = getNext7Days();
  const [selectedDate, setSelectedDate] = useState(dates[0]);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [loading, setLoading] = useState(false);

  // For services with no duration, use client-specified custom slots directly
  const isCustomMode = customSlots && customSlots.length > 0;

  useEffect(() => {
    setSelectedSlot(null);

    if (isCustomMode) {
      setSlots(
        buildCustomSlotObjects(customSlots, selectedDate, staffId ?? "", staffName ?? "")
      );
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
          // Deduplicate by start time, and drop slots already in the past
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

  function handleContinue() {
    if (!selectedSlot) return;
    const qs = new URLSearchParams({
      serviceId,
      staffId: selectedSlot.staffId,
      startTime: selectedSlot.start,
      staffName: selectedSlot.staffName,
    });
    router.push(`/book/${businessSlug}/confirm?${qs.toString()}`);
  }

  // No active staff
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
      {/* Date picker */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {dates.map((d) => {
          const date = new Date(d + "T00:00:00");
          const isSelected = d === selectedDate;
          return (
            <button
              key={d}
              onClick={() => setSelectedDate(d)}
              className={[
                "flex flex-col items-center rounded-xl border px-4 py-3 text-sm min-w-[70px] transition-colors",
                isSelected
                  ? "border-[#E80819] bg-[#E80819] text-white"
                  : "border-gray-200 bg-white text-gray-700 hover:border-[#E80819]",
              ].join(" ")}
            >
              <span className="text-xs font-medium">{t[DAY_INDEX_KEYS[date.getDay()]] ?? DAY_INDEX_KEYS[date.getDay()]}</span>
              <span className="text-lg font-bold">{date.getDate()}</span>
            </button>
          );
        })}
      </div>

      {/* Slot grid */}
      <TimeSlotGrid
        slots={slots}
        selectedSlot={selectedSlot}
        onSelect={setSelectedSlot}
        loading={loading}
        emptyMessage={t.noAvailableSlots}
      />

      {/* Staff info for selected slot — only shown when there are multiple public staff members */}
      {selectedSlot && staffCount > 1 && (
        <p className="text-sm text-gray-600">
          {t.slotWith} <span className="font-medium">{selectedSlot.staffName}</span>
        </p>
      )}

      {/* Continue button */}
      <Button
        onClick={handleContinue}
        disabled={!selectedSlot}
        className="w-full"
      >
        {t.slotContinue}
      </Button>
    </div>
  );
}
