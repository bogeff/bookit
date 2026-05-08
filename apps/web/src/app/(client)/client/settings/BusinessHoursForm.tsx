"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@bookit/ui";

const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;
const DAY_LABELS: Record<string, string> = {
  MONDAY: "Monday", TUESDAY: "Tuesday", WEDNESDAY: "Wednesday",
  THURSDAY: "Thursday", FRIDAY: "Friday", SATURDAY: "Saturday", SUNDAY: "Sunday",
};

interface HourRow {
  dayOfWeek: string;
  enabled: boolean;
  openTime: string;
  closeTime: string;
}

interface Props {
  initialHours: Array<{ dayOfWeek: string; openTime: string; closeTime: string }>;
  initialBreaks: Array<{ startTime: string; endTime: string; label: string | null }>;
}

export function BusinessHoursForm({ initialHours, initialBreaks }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingMap = new Map(initialHours.map((h) => [h.dayOfWeek, h]));

  const [rows, setRows] = useState<HourRow[]>(
    DAYS.map((d) => {
      const existing = existingMap.get(d);
      return {
        dayOfWeek: d,
        enabled: !!existing,
        openTime: existing?.openTime ?? "09:00",
        closeTime: existing?.closeTime ?? "18:00",
      };
    })
  );

  const [breakStart, setBreakStart] = useState(initialBreaks[0]?.startTime ?? "12:00");
  const [breakEnd, setBreakEnd] = useState(initialBreaks[0]?.endTime ?? "13:00");
  const [breakEnabled, setBreakEnabled] = useState(initialBreaks.length > 0);

  function updateRow(i: number, field: keyof HourRow, value: string | boolean) {
    setRows(rows.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  }

  async function handleSave() {
    setError(null);
    setLoading(true);

    const hours = rows
      .filter((r) => r.enabled)
      .map((r) => ({ dayOfWeek: r.dayOfWeek, openTime: r.openTime, closeTime: r.closeTime }));

    const breaks = breakEnabled
      ? [{ startTime: breakStart, endTime: breakEnd, label: "Break" }]
      : [];

    try {
      const res = await fetch("/api/client/business/hours", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hours, breaks }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message ?? "Failed to save");
        return;
      }
      router.refresh();
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <div key={r.dayOfWeek} className="flex items-center gap-3">
          <label className="flex items-center gap-2 w-28">
            <input
              type="checkbox"
              checked={r.enabled}
              onChange={(e) => updateRow(i, "enabled", e.target.checked)}
              className="rounded border-gray-300"
            />
            <span className="text-sm text-gray-700">{DAY_LABELS[r.dayOfWeek]}</span>
          </label>
          {r.enabled ? (
            <>
              <input
                type="time"
                value={r.openTime}
                onChange={(e) => updateRow(i, "openTime", e.target.value)}
                className="rounded-lg border border-gray-300 px-2 py-1 text-sm"
              />
              <span className="text-gray-400">–</span>
              <input
                type="time"
                value={r.closeTime}
                onChange={(e) => updateRow(i, "closeTime", e.target.value)}
                className="rounded-lg border border-gray-300 px-2 py-1 text-sm"
              />
            </>
          ) : (
            <span className="text-sm text-gray-400">Closed</span>
          )}
        </div>
      ))}

      <div className="border-t pt-3 mt-3">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={breakEnabled}
            onChange={(e) => setBreakEnabled(e.target.checked)}
            className="rounded border-gray-300"
          />
          <span className="text-sm font-medium text-gray-700">Daily break</span>
        </label>
        {breakEnabled && (
          <div className="mt-2 flex items-center gap-3 pl-6">
            <input
              type="time"
              value={breakStart}
              onChange={(e) => setBreakStart(e.target.value)}
              className="rounded-lg border border-gray-300 px-2 py-1 text-sm"
            />
            <span className="text-gray-400">–</span>
            <input
              type="time"
              value={breakEnd}
              onChange={(e) => setBreakEnd(e.target.value)}
              className="rounded-lg border border-gray-300 px-2 py-1 text-sm"
            />
          </div>
        )}
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      <Button onClick={handleSave} loading={loading} className="w-full mt-2">
        Save hours
      </Button>
    </div>
  );
}
