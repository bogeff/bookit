import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { EmptyState } from "./EmptyState";

describe("EmptyState", () => {
  it("renders the title", () => {
    render(<EmptyState title="Нема термини" />);
    expect(screen.getByText("Нема термини")).toBeInTheDocument();
  });

  it("renders an optional description", () => {
    render(<EmptyState title="Нема термини" description="Додадете го првиот." />);
    expect(screen.getByText("Додадете го првиот.")).toBeInTheDocument();
  });

  it("omits the description when not given", () => {
    const { container } = render(<EmptyState title="Нема термини" />);
    expect(container.querySelectorAll("p")).toHaveLength(1);
  });

  it("renders an icon and an action", () => {
    render(
      <EmptyState
        title="Нема услуги"
        icon={<svg data-testid="icon" />}
        action={<button>Додади</button>}
      />,
    );
    expect(screen.getByTestId("icon")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Додади" })).toBeInTheDocument();
  });

  it("is not an alert — nothing went wrong", () => {
    render(<EmptyState title="Нема термини" />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
