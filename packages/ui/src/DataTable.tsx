import React from "react";
import { SkeletonTable } from "./Skeleton";

export type SortDirection = "asc" | "desc";

export interface DataTableColumn<T> {
  key: string;
  /** Already-translated. Rendered in the mono eyebrow style the design uses. */
  header: React.ReactNode;
  align?: "left" | "right" | "center";
  /** Set when the column can be sorted; enables the header button. */
  sortKey?: string;
  className?: string;
  headerClassName?: string;
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: ReadonlyArray<DataTableColumn<T>>;
  rows: ReadonlyArray<T>;
  rowKey: (row: T) => string;

  /**
   * `error` and `empty` are REQUIRED, deliberately.
   *
   * Every portal fetch used to swallow its failure and render an empty list, so
   * an unreachable database was indistinguishable from a business with no
   * bookings. Making both nodes part of the type means a table cannot be built
   * without deciding what a failure looks like. → Backlog IMP-41, handoff §9 F-8.
   */
  error: React.ReactNode;
  empty: React.ReactNode;
  isError?: boolean;
  isLoading?: boolean;
  /** Defaults to a skeleton shaped like the columns. */
  loading?: React.ReactNode;

  sort?: { key: string; direction: SortDirection };
  onSortChange?: (key: string) => void;

  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string;
  /** Pagination, counts, a bulk-action bar. */
  footer?: React.ReactNode;
  caption?: string;
  className?: string;
}

const alignClasses = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
} as const;

/** The one table. → design handoff §9 F-7, which found two table systems across the portals. */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  error,
  empty,
  isError = false,
  isLoading = false,
  loading,
  sort,
  onSortChange,
  onRowClick,
  rowClassName,
  footer,
  caption,
  className = "",
}: DataTableProps<T>) {
  if (isError) return <>{error}</>;
  if (isLoading) {
    return <>{loading ?? <SkeletonTable columns={columns.length} label={caption} />}</>;
  }
  if (rows.length === 0) return <>{empty}</>;

  return (
    <div className={["w-full overflow-x-auto", className].join(" ")}>
      <table className="w-full border-collapse text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-line/10">
            {columns.map((col) => {
              const align = alignClasses[col.align ?? "left"];
              const sorted = sort && col.sortKey && sort.key === col.sortKey;
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={
                    sorted ? (sort.direction === "asc" ? "ascending" : "descending") : undefined
                  }
                  className={[
                    "whitespace-nowrap px-3 py-2.5 font-jetbrains text-[11px]",
                    "font-medium uppercase tracking-wider text-faint",
                    align,
                    col.headerClassName ?? "",
                  ].join(" ")}
                >
                  {col.sortKey && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => onSortChange(col.sortKey as string)}
                      className="inline-flex items-center gap-1 uppercase tracking-wider transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      {col.header}
                      {sorted && (
                        <span aria-hidden="true">{sort.direction === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = rowKey(row);
            return (
              <tr
                key={key}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={[
                  "border-b border-line/[.06] last:border-0",
                  onRowClick ? "cursor-pointer transition-colors hover:bg-line/[.03]" : "",
                  rowClassName?.(row) ?? "",
                ].join(" ")}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={[
                      "px-3 py-3 align-middle text-ink",
                      alignClasses[col.align ?? "left"],
                      col.className ?? "",
                    ].join(" ")}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {footer && (
        <div className="flex items-center justify-between gap-4 border-t border-line/10 px-4 py-3 text-sm text-muted">
          {footer}
        </div>
      )}
    </div>
  );
}
