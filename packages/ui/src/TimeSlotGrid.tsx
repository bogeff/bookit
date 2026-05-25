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
          <div key={i} className="h-10 rounded-lg bg-gray-100 animate-pulse" />
        ))}
      </div>
    );
  }

  if (slots.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-gray-500">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {slots.map((slot) => {
        const isDisabled = slot.available === false;
        const isSelected =
          !isDisabled &&
          selectedSlot?.start === slot.start &&
          selectedSlot?.staffId === slot.staffId;

        const baseClass = "rounded-lg border px-3 py-2 text-sm font-medium transition-colors";
        const stateClass = isDisabled
          ? "border-gray-200 bg-gray-50 text-gray-400 line-through cursor-not-allowed"
          : isSelected
            ? "border-[#E80819] bg-[#E80819] text-white"
            : "border-gray-200 bg-white text-gray-800 hover:border-[#E80819] hover:bg-red-50";

        return (
          <button
            key={`${slot.start}-${slot.staffId || "unavailable"}`}
            type="button"
            disabled={isDisabled}
            aria-disabled={isDisabled}
            onClick={() => !isDisabled && onSelect(slot)}
            className={`${baseClass} ${stateClass}`}
          >
            {formatTime(slot.start)}
          </button>
        );
      })}
    </div>
  );
}
