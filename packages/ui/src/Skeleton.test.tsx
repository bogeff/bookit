import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Skeleton, SkeletonTable } from "./Skeleton";

describe("Skeleton", () => {
  it("is decorative", () => {
    const { container } = render(<Skeleton />);
    expect(container.firstChild).toHaveAttribute("aria-hidden", "true");
  });

  it("merges a custom class", () => {
    const { container } = render(<Skeleton className="h-8 w-32" />);
    expect((container.firstChild as HTMLElement).className).toContain("h-8 w-32");
  });
});

describe("SkeletonTable", () => {
  it("marks itself busy for assistive tech", () => {
    render(<SkeletonTable label="Термини" />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("aria-label", "Термини");
  });

  it("draws the requested number of placeholder cells", () => {
    const { container } = render(<SkeletonTable rows={3} columns={5} />);
    // 3 rows x 5 columns of blocks, plus nothing else aria-hidden
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(15);
  });

  it("defaults to six rows of four", () => {
    const { container } = render(<SkeletonTable />);
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(24);
  });
});
