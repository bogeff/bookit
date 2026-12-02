import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusPill, bookingStatusTone, businessStatusTone } from "./StatusPill";

describe("StatusPill", () => {
  it("renders the caller's label", () => {
    render(<StatusPill>Потврден</StatusPill>);
    expect(screen.getByText("Потврден")).toBeInTheDocument();
  });

  it("is neutral by default", () => {
    render(<StatusPill>Без план</StatusPill>);
    expect(screen.getByText("Без план").className).toContain("text-muted");
  });

  it.each([
    ["ok", "text-ok"],
    ["warn", "text-warn"],
    ["danger", "text-danger"],
    ["info", "text-link"],
  ] as const)("applies the %s tone", (tone, expected) => {
    render(<StatusPill tone={tone}>Статус</StatusPill>);
    expect(screen.getByText("Статус").className).toContain(expected);
  });

  it("draws a decorative dot by default", () => {
    const { container } = render(<StatusPill tone="ok">Одобрено</StatusPill>);
    const dot = container.querySelector('[aria-hidden="true"]');
    expect(dot).not.toBeNull();
    expect(dot!.className).toContain("bg-ok-dot");
  });

  it("omits the dot when asked", () => {
    const { container } = render(<StatusPill dot={false}>Про</StatusPill>);
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it("passes through a custom class", () => {
    render(<StatusPill className="ml-2">Нацрт</StatusPill>);
    expect(screen.getByText("Нацрт").className).toContain("ml-2");
  });

  it("maps every booking status to a tone", () => {
    expect(bookingStatusTone).toEqual({
      pending: "warn",
      confirmed: "ok",
      cancelled: "neutral",
      no_show: "danger",
      completed: "ok",
    });
  });

  it("maps every business status to a tone", () => {
    expect(businessStatusTone).toEqual({
      pending: "warn",
      approved: "ok",
      suspended: "danger",
    });
  });
});
