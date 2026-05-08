"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@bookit/ui";

interface Override {
  id?: string;
  date: string;
  openTime: string | null;
  closeTime: string | null;
}

interface Props {
  staffId: string;
  existing: Override[];
}

export function ScheduleOverrides({ staffId, existing }: Props) {
  const router = useRouter();
  const [overrides, setOverrides] = useState<Override[]>(
    existing.map((o) => ({
      date: o.date.slice(0, 10),
      openTime: o.openTime,
      closeTime: o.closeTime,
    }))
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addRow() {
    setOverrides([...overrides, { date: "", openTime: "09:00", closeTime: "18:00" }]);
  }

  function removeRow(i: number) {
    setOverrides(overrides.filter((_, idx) => idx !== i));
  }

  function updateRow(i: number, field: keyof Override, value: string | null) {
    setOverrides(overrides.map((o, idx) => (idx === i ? { ...o, [field]: value } : o)));
  }

  function toggleDayOff(i: number) {
    const o = overrides[i];
    if (o.openTime === null) {
      updateRow(i, "openTime", "09:00");
      updateRow(i, "closeTime", "18:00");
    } else {
      setOverrides(overrides.map((item, idx) =>
        idx === i ? { ...item, openTime: null, closeTime: null } : item
      ));
    }
  }

  async function handleSave() {
    setError(null);
    setLoading(true);

    try {
      const res = await fetch(`/api/client/staff/${staffId}/schedule`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(overrides),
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
      {overrides.map((o, i) => (
        <div key={i} className="flex items-end gap-2 rounded-lg border p-3">
          <Input
            label="Date"
            type="date"
            value={o.date}
            onChange={(e) => updateRow(i, "date", e.target.value)}
            className="w-40"
          />
          {o.openTime !== null ? (
            <>
              <Input
                label="Open"
                type="time"
                value={o.openTime ?? ""}
                onChange={(e) => updateRow(i, "openTime", e.target.value)}
                className="w-28"
              />
              <Input
                label="Close"
                type="time"
                value={o.closeTime ?? ""}
                onChange={(e) => updateRow(i, "closeTime", e.target.value)}
                className="w-28"
              />
            </>
          ) : (
            <span className="self-center text-sm text-red-500 font-medium px-2">Day off</span>
          )}
          <button
            type="button"
            onClick={() => toggleDayOff(i)}
            className="text-xs text-gray-500 hover:text-gray-700 px-2 py-1"
          >
            {o.openTime !== null ? "Mark off" : "Set hours"}
          </button>
          <button
            type="button"
            onClick={() => removeRow(i)}
            className="text-xs text-red-500 hover:text-red-700 px-2 py-1"
          >
            Remove
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={addRow}
        className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
      >
        + Add override
      </button>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      <Button onClick={handleSave} loading={loading} className="w-full">
        Save schedule overrides
      </Button>
    </div>
  );
}
