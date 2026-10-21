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

// Visual state is asserted through `data-state`, not through Tailwind class
// names: the chips are themed with "Night Shift" tokens, so the class strings
// change whenever the palette does, while the three states do not.
const stateOf = (el: HTMLElement) => el.getAttribute("data-state");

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

  it("marks the active slot as selected", () => {
    render(<TimeSlotGrid slots={SLOTS} selectedSlot={SLOTS[0]} onSelect={vi.fn()} />);
    const buttons = screen.getAllByRole("button");
    expect(stateOf(buttons[0])).toBe("selected");
    expect(buttons[0]).toHaveAttribute("aria-pressed", "true");
  });

  it("does not mark unselected slots as selected", () => {
    render(<TimeSlotGrid slots={SLOTS} selectedSlot={SLOTS[0]} onSelect={vi.fn()} />);
    const buttons = screen.getAllByRole("button");
    expect(stateOf(buttons[1])).toBe("available");
    expect(buttons[1]).toHaveAttribute("aria-pressed", "false");
  });

  it("no slot is selected when selectedSlot is null", () => {
    render(<TimeSlotGrid slots={SLOTS} selectedSlot={null} onSelect={vi.fn()} />);
    screen.getAllByRole("button").forEach((btn) => {
      expect(stateOf(btn)).toBe("available");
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
    expect(stateOf(buttons[0])).toBe("selected");
    expect(stateOf(buttons[1])).toBe("available");
  });

  // ─────────────────────────────────────────────────────────────────────
  // Disabled slots: rendered visually but not selectable. The customer
  // sees the full day's grid with blocked times grayed out, matching the
  // backend's natural-grid + available:false synthesis.
  // ─────────────────────────────────────────────────────────────────────
  describe("disabled slots", () => {
    const MIXED: AvailableSlot[] = [
      { start: "2026-05-18T09:00:00Z", end: "2026-05-18T10:00:00Z", staffId: "", staffName: "", available: false },
      { start: "2026-05-18T10:00:00Z", end: "2026-05-18T11:00:00Z", staffId: "staff-1", staffName: "Alice", available: true },
      { start: "2026-05-18T11:00:00Z", end: "2026-05-18T12:00:00Z", staffId: "", staffName: "", available: false },
    ];

    it("renders disabled slots with the disabled HTML attribute", () => {
      render(<TimeSlotGrid slots={MIXED} selectedSlot={null} onSelect={vi.fn()} />);
      const buttons = screen.getAllByRole("button");
      expect(buttons[0]).toBeDisabled();
      expect(buttons[1]).not.toBeDisabled();
      expect(buttons[2]).toBeDisabled();
    });

    it("does not call onSelect when a disabled slot is clicked", () => {
      const onSelect = vi.fn();
      render(<TimeSlotGrid slots={MIXED} selectedSlot={null} onSelect={onSelect} />);
      const buttons = screen.getAllByRole("button");
      fireEvent.click(buttons[0]);
      fireEvent.click(buttons[2]);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it("still calls onSelect for available slots in a mixed list", () => {
      const onSelect = vi.fn();
      render(<TimeSlotGrid slots={MIXED} selectedSlot={null} onSelect={onSelect} />);
      fireEvent.click(screen.getAllByRole("button")[1]);
      expect(onSelect).toHaveBeenCalledWith(MIXED[1]);
    });

    it("marks disabled slots unavailable and strikes them through", () => {
      render(<TimeSlotGrid slots={MIXED} selectedSlot={null} onSelect={vi.fn()} />);
      const buttons = screen.getAllByRole("button");
      expect(stateOf(buttons[0])).toBe("unavailable");
      expect(buttons[0].className).toContain("cursor-not-allowed");
      expect(buttons[0].className).toContain("line-through");
      // aria-pressed is meaningless on a slot that cannot be chosen
      expect(buttons[0]).not.toHaveAttribute("aria-pressed");
    });

    it("never selects a disabled slot, even if selectedSlot matches", () => {
      // Edge case: parent code accidentally passes a disabled slot as selectedSlot.
      // The UI must not visually select it.
      render(
        <TimeSlotGrid
          slots={MIXED}
          selectedSlot={MIXED[0]}
          onSelect={vi.fn()}
        />,
      );
      const buttons = screen.getAllByRole("button");
      expect(stateOf(buttons[0])).toBe("unavailable");
    });

    it("treats undefined `available` as bookable (backward compat)", () => {
      const legacy: AvailableSlot = {
        start: "2026-05-18T09:00:00Z",
        end: "2026-05-18T10:00:00Z",
        staffId: "staff-1",
        staffName: "Alice",
        // available omitted
      };
      const onSelect = vi.fn();
      render(<TimeSlotGrid slots={[legacy]} selectedSlot={null} onSelect={onSelect} />);
      const button = screen.getByRole("button");
      expect(button).not.toBeDisabled();
      expect(stateOf(button)).toBe("available");
      fireEvent.click(button);
      expect(onSelect).toHaveBeenCalledWith(legacy);
    });
  });
});
