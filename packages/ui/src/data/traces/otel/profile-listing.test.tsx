import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ClickyNode } from "../../Clicky";
import { formatTimestamp } from "../../cells/timestamp-format";
import { profileListingSort, profileTraceListing } from "./profile-listing";

const table: ClickyNode = {
  kind: "table",
  columns: [
    { name: "operation", label: "Operation", sortKey: "op_sort" },
    { name: "service", label: "Service", filterKey: "filter.service", filterable: true },
    { name: "hidden", label: "Hidden", defaultHidden: true },
  ],
  rows: [{ cells: { operation: { kind: "text", text: "GET /", plain: "GET /" } } }],
};

describe("profileListingSort", () => {
  it("maps the server sort key back to its column and a header sort to the server key", () => {
    const onChange = vi.fn();
    const sorting = profileListingSort(table, { value: { key: "op_sort", dir: "asc" }, onChange });
    expect(sorting.sort).toEqual({ key: "operation", dir: "asc" });
    expect(sorting.manualSort).toBe(true);
    sorting.onSortChange({ key: "operation", dir: "desc" });
    expect(onChange).toHaveBeenCalledWith({ key: "op_sort", dir: "desc" });
    sorting.onSortChange(null);
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("has no sort while the server applies none", () => {
    expect(profileListingSort(table, { value: null, onChange: vi.fn() }).sort).toBeNull();
  });

  it("fails loudly when the server sorts by a key no column declares", () => {
    expect(() => profileListingSort(table, { value: { key: "nope", dir: "asc" }, onChange: vi.fn() })).toThrow(
      "Server sort key nope does not match a trace listing column",
    );
  });

  it("fails loudly when a clicked column has no server sort key", () => {
    const sorting = profileListingSort(table, { value: null, onChange: vi.fn() });
    expect(() => sorting.onSortChange({ key: "service", dir: "asc" })).toThrow(
      "Trace listing column service does not declare a server sort key",
    );
  });
});

describe("profileTraceListing", () => {
  const rows = [{ _trace: { spanId: "a" } }];

  it("fixes the width of instants and durations, and of nothing else", () => {
    const { columns } = profileTraceListing(rows, {
      kind: "table",
      columns: [
        { name: "timestamp", kind: "timestamp", type: "datetime", format: "date" },
        { name: "duration_ms", type: "duration", format: "duration" },
        { name: "operation", type: "string" },
      ],
      rows: [{ cells: {} }],
    });
    expect(columns.map((column) => column.widthChars)).toEqual([20, 12, undefined]);
  });

  it("pairs each row with its rendered cells and drops default-hidden columns", () => {
    const listing = profileTraceListing(rows, table);
    expect(listing.columns.map((column) => column.key)).toEqual(["operation", "service"]);
    expect(listing.columns.map((column) => column.sortable)).toEqual([true, false]);
    expect(listing.rows).toEqual([{ ...rows[0], _presentation: table.rows![0]!.cells }]);
  });

  // DataTable hoists the server time range into the bar's trailing slot only
  // for a column it knows is the timestamp; without the kind it stays a chip
  // wherever the timestamp column falls among the filters.
  it("keeps the timestamp kind so the table can hoist the server time range", () => {
    const timed: ClickyNode = {
      ...table,
      columns: [{ name: "timestamp", label: "Timestamp", kind: "timestamp", filterKey: "filter.timestamp" }, ...table.columns!],
    };
    const [timestamp, operation] = profileTraceListing(rows, timed).columns;
    expect(timestamp).toMatchObject({ key: "timestamp", kind: "timestamp", filterKey: "filter.timestamp" });
    expect(operation).not.toHaveProperty("kind");
  });

  it("only gives a column a server filter key when the table declares one", () => {
    const [operation, service] = profileTraceListing(rows, table).columns;
    expect(operation).not.toHaveProperty("filterKey");
    expect(service).toMatchObject({ filterKey: "filter.service", filterable: true });
  });

  it.each([
    { name: "is not a table", node: { kind: "text" } as ClickyNode },
    { name: "has no columns", node: { kind: "table", rows: table.rows } as ClickyNode },
    { name: "has a different row count", node: { ...table, rows: [] } as ClickyNode },
  ])("rejects a rendered node that $name", ({ node }) => {
    expect(() => profileTraceListing(rows, node)).toThrow("Trace listing requires a rendered table matching the span rows");
  });
});

describe("instants in the trace listing", () => {
  it("shows an instant in the reader's zone with its milliseconds", () => {
    const instant = "2026-12-22T18:26:27.689Z";
    const listing = profileTraceListing([{ _trace: { spanId: "a" } }], {
      kind: "table",
      columns: [{ name: "started_at", label: "Time", type: "datetime", format: "date" }],
      rows: [{ cells: { started_at: { kind: "text", text: "2026-12-22 18:26:27", plain: "2026-12-22 18:26:27", filterValue: instant } } }],
    });
    render(<>{listing.columns[0]!.render!(undefined, listing.rows[0]!)}</>);
    const cell = screen.getByTitle(instant);
    expect(cell).toHaveTextContent(formatTimestamp(new Date(instant), "precise"));
    expect(cell).toHaveTextContent(/\D689/);
  });
});
