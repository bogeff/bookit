import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataTable, type DataTableColumn } from "./DataTable";

interface Row {
  id: string;
  client: string;
  price: number;
}

const rows: Row[] = [
  { id: "a", client: "Јована Костовска", price: 550 },
  { id: "b", client: "Арта Бериша", price: 900 },
];

const columns: DataTableColumn<Row>[] = [
  { key: "client", header: "КЛИЕНТ", sortKey: "client", render: (r) => r.client },
  { key: "price", header: "ЦЕНА", align: "right", render: (r) => r.price },
];

const base = {
  columns,
  rowKey: (r: Row) => r.id,
  error: <div>Не може да се вчита</div>,
  empty: <div>Нема термини</div>,
};

describe("DataTable", () => {
  it("renders a row per record and a cell per column", () => {
    render(<DataTable {...base} rows={rows} />);
    expect(screen.getByText("Јована Костовска")).toBeInTheDocument();
    expect(screen.getByText("900")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(3); // header + 2
  });

  it("renders the error node instead of the table when the fetch failed", () => {
    render(<DataTable {...base} rows={[]} isError />);
    expect(screen.getByText("Не може да се вчита")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("prefers the error node over the empty node — a failure is not an empty list", () => {
    // IMP-41: these two states were indistinguishable across both portals.
    render(<DataTable {...base} rows={[]} isError />);
    expect(screen.queryByText("Нема термини")).toBeNull();
  });

  it("renders the empty node when there is genuinely nothing", () => {
    render(<DataTable {...base} rows={[]} />);
    expect(screen.getByText("Нема термини")).toBeInTheDocument();
  });

  it("renders a skeleton while loading", () => {
    render(<DataTable {...base} rows={[]} isLoading caption="Термини" />);
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("Нема термини")).toBeNull();
  });

  it("accepts a custom loading node", () => {
    render(<DataTable {...base} rows={[]} isLoading loading={<div>Се вчитува…</div>} />);
    expect(screen.getByText("Се вчитува…")).toBeInTheDocument();
  });

  it("marks the sorted column and calls back on click", async () => {
    const onSortChange = vi.fn();
    render(
      <DataTable
        {...base}
        rows={rows}
        sort={{ key: "client", direction: "asc" }}
        onSortChange={onSortChange}
      />,
    );
    expect(screen.getByRole("columnheader", { name: /КЛИЕНТ/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    await userEvent.click(screen.getByRole("button", { name: /КЛИЕНТ/ }));
    expect(onSortChange).toHaveBeenCalledWith("client");
  });

  it("reports descending sort", () => {
    render(
      <DataTable
        {...base}
        rows={rows}
        sort={{ key: "client", direction: "desc" }}
        onSortChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("columnheader", { name: /КЛИЕНТ/ })).toHaveAttribute(
      "aria-sort",
      "descending",
    );
  });

  it("leaves an unsortable column as plain text", () => {
    render(<DataTable {...base} rows={rows} onSortChange={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "ЦЕНА" })).toBeNull();
  });

  it("calls onRowClick with the row", async () => {
    const onRowClick = vi.fn();
    render(<DataTable {...base} rows={rows} onRowClick={onRowClick} />);
    await userEvent.click(screen.getByText("Арта Бериша"));
    expect(onRowClick).toHaveBeenCalledWith(rows[1]);
  });

  it("applies a per-row class", () => {
    render(
      <DataTable {...base} rows={rows} rowClassName={(r) => (r.id === "a" ? "is-selected" : "")} />,
    );
    expect(screen.getAllByRole("row")[1].className).toContain("is-selected");
  });

  it("renders a footer and a screen-reader caption", () => {
    render(<DataTable {...base} rows={rows} caption="Листа на термини" footer={<span>1–2 од 40</span>} />);
    expect(screen.getByText("1–2 од 40")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Листа на термини" })).toBeInTheDocument();
  });
});
