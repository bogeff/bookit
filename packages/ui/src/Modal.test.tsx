import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Modal } from "./Modal";

describe("Modal", () => {
  it("renders nothing when open is false", () => {
    render(
      <Modal open={false} onClose={vi.fn()}>
        Hidden content
      </Modal>
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Hidden content")).not.toBeInTheDocument();
  });

  it("renders the dialog when open is true", () => {
    render(
      <Modal open={true} onClose={vi.fn()}>
        Visible content
      </Modal>
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Visible content")).toBeInTheDocument();
  });

  it("renders the title when provided", () => {
    render(
      <Modal open={true} onClose={vi.fn()} title="Confirm Action">
        Content
      </Modal>
    );
    expect(screen.getByText("Confirm Action")).toBeInTheDocument();
  });

  it("does not render a title element when title is omitted", () => {
    render(
      <Modal open={true} onClose={vi.fn()}>
        Content
      </Modal>
    );
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("calls onClose when the backdrop is clicked", () => {
    const onClose = vi.fn();
    const { container } = render(
      <Modal open={true} onClose={onClose}>
        Content
      </Modal>
    );
    const backdrop = container.querySelector(".bg-black\\/50") as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("calls onClose when the close button is clicked", () => {
    const onClose = vi.fn();
    render(
      <Modal open={true} onClose={onClose} title="Test Modal">
        Content
      </Modal>
    );
    fireEvent.click(screen.getByLabelText("Close"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("calls onClose when the Escape key is pressed", () => {
    const onClose = vi.fn();
    render(
      <Modal open={true} onClose={onClose}>
        Content
      </Modal>
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("does not call onClose on Escape when the modal is closed", () => {
    const onClose = vi.fn();
    render(
      <Modal open={false} onClose={onClose}>
        Content
      </Modal>
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });
});
