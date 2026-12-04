import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Drawer } from "./Drawer";

afterEach(() => {
  // Reset body overflow that Drawer sets
  document.body.style.overflow = "";
});

describe("Drawer", () => {
  it("slides the panel off-screen when closed", () => {
    // This test used to assert that a closed drawer still answered
    // getByRole("dialog") — it was describing the FEAT-29 defect as if it were
    // the contract. The panel still stays mounted to slide; what changed is
    // that it is no longer announced. See the a11y block at the end.
    const { container } = render(
      <Drawer open={false} onClose={vi.fn()}>
        Drawer content
      </Drawer>
    );
    const panel = container.querySelector('[role="dialog"]')!;
    expect(panel.className).toContain("translate-x-full");
  });

  it("renders children when open", () => {
    render(
      <Drawer open={true} onClose={vi.fn()}>
        Drawer content
      </Drawer>
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Drawer content")).toBeInTheDocument();
  });

  it("panel has translate-x-0 class when open", () => {
    render(
      <Drawer open={true} onClose={vi.fn()}>
        Content
      </Drawer>
    );
    expect(screen.getByRole("dialog").className).toContain("translate-x-0");
  });

  it("renders title when provided", () => {
    render(
      <Drawer open={true} onClose={vi.fn()} title="My Drawer">
        Content
      </Drawer>
    );
    expect(screen.getByText("My Drawer")).toBeInTheDocument();
  });

  it("does not render a title element when title is omitted", () => {
    render(
      <Drawer open={true} onClose={vi.fn()}>
        Content
      </Drawer>
    );
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("calls onClose when the close button is clicked", () => {
    const onClose = vi.fn();
    render(
      <Drawer open={true} onClose={onClose}>
        Content
      </Drawer>
    );
    fireEvent.click(screen.getByLabelText("Close"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("calls onClose when the backdrop is clicked", () => {
    const onClose = vi.fn();
    const { container } = render(
      <Drawer open={true} onClose={onClose}>
        Content
      </Drawer>
    );
    const backdrop = container.querySelector("[aria-hidden]") as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("calls onClose when Escape key is pressed while open", () => {
    const onClose = vi.fn();
    render(
      <Drawer open={true} onClose={onClose}>
        Content
      </Drawer>
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("does not call onClose on Escape when drawer is closed", () => {
    const onClose = vi.fn();
    render(
      <Drawer open={false} onClose={onClose}>
        Content
      </Drawer>
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("sets body overflow to hidden when open", () => {
    render(
      <Drawer open={true} onClose={vi.fn()}>
        Content
      </Drawer>
    );
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("restores body overflow when closed", () => {
    const { rerender } = render(
      <Drawer open={true} onClose={vi.fn()}>
        Content
      </Drawer>
    );
    expect(document.body.style.overflow).toBe("hidden");

    rerender(
      <Drawer open={false} onClose={vi.fn()}>
        Content
      </Drawer>
    );
    expect(document.body.style.overflow).toBe("");
  });
});

describe("Drawer — a closed drawer is not a dialog", () => {
  it("exposes no dialog to assistive tech while closed", () => {
    // It stays mounted so it can slide, but it used to keep role="dialog"
    // while translated off-screen, so any [role=dialog] lookup found it first
    // and screen readers were told a dialog was open. → Backlog FEAT-29
    render(
      <Drawer open={false} onClose={() => {}} title="Activity log">
        <p>body</p>
      </Drawer>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("exposes the dialog once open", () => {
    render(
      <Drawer open onClose={() => {}} title="Activity log">
        <p>body</p>
      </Drawer>,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("marks a closed drawer hidden and inert", () => {
    const { container } = render(
      <Drawer open={false} onClose={() => {}} title="Activity log">
        <p>body</p>
      </Drawer>,
    );
    const panel = container.querySelector('[role="dialog"]')!;
    expect(panel).toHaveAttribute("aria-hidden", "true");
    expect(panel).toHaveAttribute("inert");
  });

  it("drops aria-modal and the label while closed", () => {
    const { container, rerender } = render(
      <Drawer open={false} onClose={() => {}} title="Activity log">
        <p>body</p>
      </Drawer>,
    );
    const closed = container.querySelector('[role="dialog"]')!;
    expect(closed).not.toHaveAttribute("aria-labelledby");

    rerender(
      <Drawer open onClose={() => {}} title="Activity log">
        <p>body</p>
      </Drawer>,
    );
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-labelledby", "drawer-title");
  });

  it("is a token surface, never gray-*", () => {
    const { container } = render(
      <Drawer open onClose={() => {}} title="T">
        <p>body</p>
      </Drawer>,
    );
    const panel = container.querySelector('[role="dialog"]')!;
    expect(panel.className).toContain("bg-surface");
    expect(panel.className).not.toContain("bg-white");
  });
});
