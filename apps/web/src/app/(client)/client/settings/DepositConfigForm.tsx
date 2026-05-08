"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@bookit/ui";

interface Props {
  initial: {
    mode: "fixed" | "percentage";
    amount: string;
    deadlineHours: number;
    isActive: boolean;
  } | null;
}

export function DepositConfigForm({ initial }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<"fixed" | "percentage">(initial?.mode ?? "fixed");
  const [amount, setAmount] = useState(String(initial?.amount ?? "500"));
  const [deadlineHours, setDeadlineHours] = useState(String(initial?.deadlineHours ?? "24"));
  const [isActive, setIsActive] = useState(initial?.isActive ?? false);

  async function handleSave() {
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/client/business/deposit", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          amount: parseFloat(amount),
          deadlineHours: parseInt(deadlineHours, 10),
          isActive,
        }),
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
    <div className="space-y-4">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
          className="rounded border-gray-300"
        />
        <span className="text-sm font-medium text-gray-700">Enable deposit requirement</span>
      </label>

      {isActive && (
        <div className="space-y-4 pl-1">
          <div>
            <label className="text-sm font-medium text-gray-700">Mode</label>
            <div className="mt-1 flex gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === "fixed"}
                  onChange={() => setMode("fixed")}
                  className="border-gray-300"
                />
                <span className="text-sm text-gray-700">Фиксен износ (денари)</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === "percentage"}
                  onChange={() => setMode("percentage")}
                  className="border-gray-300"
                />
                <span className="text-sm text-gray-700">Percentage of service price</span>
              </label>
            </div>
          </div>

          <Input
            label={mode === "fixed" ? "Износ (денари)" : "Процент (0–100)"}
            type="number"
            min="0"
            max={mode === "percentage" ? "100" : undefined}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />

          <Input
            label="Deadline (hours before appointment)"
            type="number"
            min="1"
            max="168"
            value={deadlineHours}
            onChange={(e) => setDeadlineHours(e.target.value)}
            hint="Deposit must be paid at least this many hours before the appointment"
          />
        </div>
      )}

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      <Button onClick={handleSave} loading={loading} className="w-full">
        Save deposit config
      </Button>
    </div>
  );
}
