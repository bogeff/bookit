import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge, BookingStatusBadge, BusinessStatusBadge } from "./Badge";

describe("Badge", () => {
  it("renders children text", () => {
    render(<Badge>Active</Badge>);
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("applies gray color classes by default", () => {
    render(<Badge>Default</Badge>);
    expect(screen.getByText("Default").className).toContain("bg-gray-100");
    expect(screen.getByText("Default").className).toContain("text-gray-700");
  });

  it("applies green color classes", () => {
    render(<Badge color="green">Online</Badge>);
    expect(screen.getByText("Online").className).toContain("bg-green-100");
  });

  it("applies red color classes", () => {
    render(<Badge color="red">Error</Badge>);
    expect(screen.getByText("Error").className).toContain("bg-red-100");
  });

  it("applies yellow color classes", () => {
    render(<Badge color="yellow">Warning</Badge>);
    expect(screen.getByText("Warning").className).toContain("bg-yellow-100");
  });

  it("applies blue color classes", () => {
    render(<Badge color="blue">Info</Badge>);
    expect(screen.getByText("Info").className).toContain("bg-blue-100");
  });

  it("merges custom className", () => {
    render(<Badge className="custom-class">Tag</Badge>);
    expect(screen.getByText("Tag").className).toContain("custom-class");
  });
});

describe("BookingStatusBadge", () => {
  it("renders Confirmed for confirmed status", () => {
    render(<BookingStatusBadge status="confirmed" />);
    expect(screen.getByText("Confirmed")).toBeInTheDocument();
  });

  it("renders Cancelled with red color for cancelled status", () => {
    render(<BookingStatusBadge status="cancelled" />);
    const badge = screen.getByText("Cancelled");
    expect(badge).toBeInTheDocument();
    expect(badge.className).toContain("bg-red-100");
  });

  it("renders Pending with yellow color", () => {
    render(<BookingStatusBadge status="pending" />);
    const badge = screen.getByText("Pending");
    expect(badge.className).toContain("bg-yellow-100");
  });

  it("renders No Show for no_show status", () => {
    render(<BookingStatusBadge status="no_show" />);
    expect(screen.getByText("No Show")).toBeInTheDocument();
  });

  it("renders Completed with blue color", () => {
    render(<BookingStatusBadge status="completed" />);
    const badge = screen.getByText("Completed");
    expect(badge.className).toContain("bg-blue-100");
  });
});

describe("BusinessStatusBadge", () => {
  it("renders Approved for approved status", () => {
    render(<BusinessStatusBadge status="approved" />);
    expect(screen.getByText("Approved")).toBeInTheDocument();
  });

  it("renders Suspended for suspended status", () => {
    render(<BusinessStatusBadge status="suspended" />);
    expect(screen.getByText("Suspended")).toBeInTheDocument();
  });

  it("renders Pending for pending status", () => {
    render(<BusinessStatusBadge status="pending" />);
    expect(screen.getByText("Pending")).toBeInTheDocument();
  });
});
