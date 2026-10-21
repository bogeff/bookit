"use client";
import React from "react";
import type { AvailableSlot } from "@bookit/types";

interface TimeSlotGridProps {
  slots: AvailableSlot[];
  selectedSlot: AvailableSlot | null;
  onSelect: (slot: AvailableSlot) => void;
  loading?: boolean;
  emptyMessage?: string;
}

type SlotState = "selected" | "available" | "unavailable";

function formatTime(iso: string): string {
  const d = new Date(iso);
  // en-GB + hour12:false is the most reliable cross-browser way to get HH:MM in 24h
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Europe/Skopje",
  }).format(d);
}

// "Night Shift" tokens — the variables behind these colours are defined by the
// consuming app (apps/web/src/app/globals.css), so a slot chip follows the
// booking flow's light/dark choice without a `dark:` variant.
const STATE_CLASSES: Record<SlotState, string> = {
  selected: "border-transparent bg-brand text-white",
  available:
    "border-line/[.12] bg-field text-ink-2 hover:border-[rgb(255_74_87/.45)] hover:text-ink",
  unavailable: "cursor-not-allowed border-line/[.07] bg-line/[.02] text-ghost line-through",
};

const SELECTED_GLOW = "0 0 18px rgb(232 8 25 / calc(.6 * var(--ns-glow, 1)))";

export function TimeSlotGrid({
  slots,
  selectedSlot,
  onSelect,
  loading = false,
  emptyMessage = "No available slots for this date.",
}: TimeSlotGridProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="h-11 animate-pulse rounded-[12px] bg-line/[.06]" />
        ))}
      </div>
    );
  }

  if (slots.length === 0) {
    return <p className="py-8 text-center text-sm text-muted">{emptyMessage}</p>;
  }

  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {slots.map((slot) => {
        const isDisabled = slot.available === false;
        const isSelected =
          !isDisabled &&
          selectedSlot?.start === slot.start &&
          selectedSlot?.staffId === slot.staffId;

        const state: SlotState = isDisabled ? "unavailable" : isSelected ? "selected" : "available";

        return (
          <button
            key={`${slot.start}-${slot.staffId || "unavailable"}`}
            type="button"
            disabled={isDisabled}
            aria-disabled={isDisabled}
            aria-pressed={isDisabled ? undefined : isSelected}
            data-state={state}
            onClick={() => !isDisabled && onSelect(slot)}
            style={isSelected ? { boxShadow: SELECTED_GLOW } : undefined}
            className={`grid h-11 place-items-center rounded-[12px] border px-2 font-jetbrains text-[13px] font-semibold transition-colors ${STATE_CLASSES[state]}`}
          >
            {formatTime(slot.start)}
          </button>
        );
      })}
    </div>
  );
}
