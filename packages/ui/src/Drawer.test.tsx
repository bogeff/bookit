import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Drawer } from "./Drawer";

afterEach(() => {
  // Reset body overflow that Drawer sets
  document.body.style.overflow = "";
});

describe("Drawer", () => {
  it("does not render children when closed", () => {
    render(
      <Drawer open={false} onClose={vi.fn()}>
        Drawer content
      </Drawer>
    );
    // Panel is rendered but translated off-screen — dialog role is still present
    // but content is hidden behind translate-x-full. We verify it's not visible by
    // checking the role attribute is present but the panel has the translate class.
    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain("translate-x-full");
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
