import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TimeSlotGrid } from "./TimeSlotGrid";
import type { AvailableSlot } from "@bookit/types";

const SLOTS: AvailableSlot[] = [
  {
    start: "2026-05-18T09:00:00Z",
    end: "2026-05-18T10:00:00Z",
    staffId: "staff-1",
    staffName: "Alice",
  },
  {
    start: "2026-05-18T10:00:00Z",
    end: "2026-05-18T11:00:00Z",
    staffId: "staff-1",
    staffName: "Alice",
  },
];

describe("TimeSlotGrid", () => {
  it("renders 12 loading skeleton elements while loading", () => {
    const { container } = render(
      <TimeSlotGrid slots={[]} selectedSlot={null} onSelect={vi.fn()} loading />
    );
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(12);
  });

  it("renders empty-state message when no slots are available", () => {
    render(<TimeSlotGrid slots={[]} selectedSlot={null} onSelect={vi.fn()} />);
    expect(screen.getByText(/No available slots/i)).toBeInTheDocument();
  });

  it("renders one button per slot", () => {
    render(<TimeSlotGrid slots={SLOTS} selectedSlot={null} onSelect={vi.fn()} />);
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("calls onSelect with the correct slot when a button is clicked", () => {
    const onSelect = vi.fn();
    render(<TimeSlotGrid slots={SLOTS} selectedSlot={null} onSelect={onSelect} />);
    fireEvent.click(screen.getAllByRole("button")[0]);
    expect(onSelect).toHaveBeenCalledWith(SLOTS[0]);
  });

  it("calls onSelect with the second slot when the second button is clicked", () => {
    const onSelect = vi.fn();
    render(<TimeSlotGrid slots={SLOTS} selectedSlot={null} onSelect={onSelect} />);
    fireEvent.click(screen.getAllByRole("button")[1]);
    expect(onSelect).toHaveBeenCalledWith(SLOTS[1]);
  });

  it("applies selected styling to the active slot", () => {
    render(<TimeSlotGrid slots={SLOTS} selectedSlot={SLOTS[0]} onSelect={vi.fn()} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons[0].className).toContain("bg-indigo-600");
    expect(buttons[0].className).toContain("text-white");
  });

  it("does not apply selected styling to unselected slots", () => {
    render(<TimeSlotGrid slots={SLOTS} selectedSlot={SLOTS[0]} onSelect={vi.fn()} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons[1].className).not.toContain("bg-indigo-600");
  });

  it("no slot has selected styling when selectedSlot is null", () => {
    render(<TimeSlotGrid slots={SLOTS} selectedSlot={null} onSelect={vi.fn()} />);
    screen.getAllByRole("button").forEach((btn) => {
      expect(btn.className).not.toContain("bg-indigo-600");
    });
  });

  it("distinguishes slots by both start and staffId for selection", () => {
    const multiStaffSlots: AvailableSlot[] = [
      { start: "2026-05-18T09:00:00Z", end: "2026-05-18T10:00:00Z", staffId: "staff-1", staffName: "Alice" },
      { start: "2026-05-18T09:00:00Z", end: "2026-05-18T10:00:00Z", staffId: "staff-2", staffName: "Bob" },
    ];
    render(
      <TimeSlotGrid
        slots={multiStaffSlots}
        selectedSlot={multiStaffSlots[0]}
        onSelect={vi.fn()}
      />
    );
    const buttons = screen.getAllByRole("button");
    // Only Alice's slot should be selected even though times are identical
    expect(buttons[0].className).toContain("bg-indigo-600");
    expect(buttons[1].className).not.toContain("bg-indigo-600");
  });
});
