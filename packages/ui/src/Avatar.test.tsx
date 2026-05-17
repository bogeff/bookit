import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Avatar } from "./Avatar";

describe("Avatar", () => {
  it("renders an image when src is provided", () => {
    render(<Avatar src="https://example.com/photo.jpg" name="Alice Smith" />);
    const img = screen.getByRole("img", { name: "Alice Smith" });
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", "https://example.com/photo.jpg");
  });

  it("renders two-letter initials as fallback when src is absent", () => {
    render(<Avatar name="Alice Smith" />);
    expect(screen.getByText("AS")).toBeInTheDocument();
  });

  it("renders two-letter initials when src is null", () => {
    render(<Avatar src={null} name="Bob Brown" />);
    expect(screen.getByText("BB")).toBeInTheDocument();
  });

  it("renders a single initial for a single-word name", () => {
    render(<Avatar name="Alice" />);
    expect(screen.getByText("A")).toBeInTheDocument();
  });

  it("uses only the first two words for initials", () => {
    render(<Avatar name="Alice Marie Smith" />);
    expect(screen.getByText("AM")).toBeInTheDocument();
  });

  it("uppercases initials", () => {
    render(<Avatar name="alice smith" />);
    expect(screen.getByText("AS")).toBeInTheDocument();
  });

  it("applies sm size classes to the fallback element", () => {
    const { container } = render(<Avatar name="Alice" size="sm" />);
    expect(container.firstChild).toHaveClass("h-8", "w-8");
  });

  it("applies md size classes by default", () => {
    const { container } = render(<Avatar name="Alice" />);
    expect(container.firstChild).toHaveClass("h-10", "w-10");
  });

  it("applies lg size classes", () => {
    const { container } = render(<Avatar name="Alice" size="lg" />);
    expect(container.firstChild).toHaveClass("h-14", "w-14");
  });

  it("applies sm size classes to the image element", () => {
    render(<Avatar src="photo.jpg" name="Alice" size="sm" />);
    expect(screen.getByRole("img")).toHaveClass("h-8", "w-8");
  });

  it("merges custom className on the initials element", () => {
    const { container } = render(<Avatar name="Alice" className="border-2" />);
    expect(container.firstChild).toHaveClass("border-2");
  });
});
