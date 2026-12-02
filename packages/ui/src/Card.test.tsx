import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Card } from "./Card";

describe("Card", () => {
  it("renders a heading when titled", () => {
    render(<Card title="Денешни термини" />);
    expect(screen.getByRole("heading", { name: "Денешни термини" })).toBeInTheDocument();
  });

  it("renders subtitle and action", () => {
    render(
      <Card title="Топ услуги" subtitle="Овој месец" action={<a href="/x">Сите</a>} />,
    );
    expect(screen.getByText("Овој месец")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Сите" })).toBeInTheDocument();
  });

  it("renders no header when bare", () => {
    render(<Card>content</Card>);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("content")).toBeInTheDocument();
  });

  it("pads the body by default and drops it when flush", () => {
    const { container, rerender } = render(<Card title="T">body</Card>);
    expect(container.querySelector("section > div")!.className).toContain("px-5");
    rerender(
      <Card title="T" flush>
        body
      </Card>,
    );
    expect(container.querySelector("section > div")!.className).not.toContain("px-5");
  });

  it("is a token surface, never gray-*", () => {
    const { container } = render(<Card title="T" />);
    const cls = (container.firstChild as HTMLElement).className;
    expect(cls).toContain("bg-surface");
    expect(cls).not.toContain("gray-");
  });
});
