import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ErrorState } from "./ErrorState";

describe("ErrorState", () => {
  it("announces itself as an alert", () => {
    render(<ErrorState title="Не може да се вчита" />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("renders the title and description", () => {
    render(<ErrorState title="Не може да се вчита" description="Обидете се повторно." />);
    expect(screen.getByText("Не може да се вчита")).toBeInTheDocument();
    expect(screen.getByText("Обидете се повторно.")).toBeInTheDocument();
  });

  it("renders a retry button and calls back", async () => {
    const onRetry = vi.fn();
    render(<ErrorState title="Грешка" onRetry={onRetry} retryLabel="Повторно" />);
    await userEvent.click(screen.getByRole("button", { name: "Повторно" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders no button when there is nothing to retry", () => {
    render(<ErrorState title="Грешка" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("is distinguishable from an empty result", () => {
    // The whole point of IMP-41: a failed fetch must not look like "no data".
    render(<ErrorState title="Не може да се вчита" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Не може да се вчита");
  });
});
