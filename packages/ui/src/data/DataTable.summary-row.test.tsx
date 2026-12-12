import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DataTable, type DataTableColumn } from "./DataTable";

type Row = { account: string; debit: number; credit: number };

const data: Row[] = [
  { account: "Cash", debit: 100, credit: 0 },
  { account: "Loan", debit: 0, credit: 40 },
  { account: "Fees", debit: 25, credit: 0 },
];

const columns: DataTableColumn<Row>[] = [
  { key: "account", label: "Account" },
  { key: "debit", label: "Debit", align: "right" },
  { key: "credit", label: "Credit", align: "right" },
];

const sum = (rows: Row[], key: "debit" | "credit") =>
  rows.reduce((total, row) => total + row[key], 0);

function summaryCells(): HTMLElement[] {
  const summary = screen.getByTestId("data-table-summary-row");
  return within(summary).getAllByRole("cell");
}

describe("DataTable summaryRow", () => {
  it("renders one cell per visible column, aligned with the body columns", () => {
    render(
      <DataTable
        data={data}
        columns={columns}
        summaryRow={{
          label: "Total",
          cells: {
            debit: ({ rows }) => sum(rows, "debit"),
            credit: ({ rows }) => sum(rows, "credit"),
          },
        }}
      />,
    );

    const cells = summaryCells();
    expect(cells.map((cell) => cell.textContent)).toEqual(["Total", "125", "40"]);
    expect(cells[1]).toHaveClass("text-right", "tabular-nums");
    expect(cells[0]).toHaveClass("text-left");
    expect(screen.getByTestId("data-table-summary-row").tagName).toBe("TFOOT");
  });

  it("accepts a static node for a column", () => {
    render(
      <DataTable
        data={data}
        columns={columns}
        summaryRow={{ cells: { account: <strong>All accounts</strong> } }}
      />,
    );

    expect(summaryCells()[0]).toHaveTextContent("All accounts");
    expect(summaryCells()[1]).toHaveTextContent("");
  });

  it("totals only the rows left after filtering", () => {
    vi.useFakeTimers();
    render(
      <DataTable
        data={data}
        columns={columns}
        autoFilter
        summaryRow={{ cells: { debit: ({ rows }) => sum(rows, "debit") } }}
      />,
    );
    expect(summaryCells()[1]).toHaveTextContent("125");

    fireEvent.change(screen.getByPlaceholderText("Search all columns…"), {
      target: { value: "Cash" },
    });
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(summaryCells()[1]).toHaveTextContent("100");
    vi.useRealTimers();
  });

  it("drops the cell of a hidden column along with the column", () => {
    render(
      <DataTable
        data={data}
        columns={columns}
        defaultHiddenColumns={["credit"]}
        summaryRow={{ cells: { debit: () => "d", credit: () => "c" } }}
      />,
    );

    expect(summaryCells().map((cell) => cell.textContent)).toEqual(["", "d"]);
  });

  it("keeps the selection column aligned", () => {
    render(
      <DataTable
        data={data}
        columns={columns}
        rowSelection={{ selectedRowIds: [], onSelectionChange: () => {} }}
        summaryRow={{ cells: { debit: () => "d" } }}
      />,
    );

    expect(summaryCells()).toHaveLength(columns.length + 1);
  });

  it("is distinct from the free-form footer, which still renders", () => {
    render(
      <DataTable
        data={data}
        columns={columns}
        footer="3 journals"
        summaryRow={{ cells: { debit: () => "d" } }}
      />,
    );

    expect(screen.getByText("3 journals")).toBeInTheDocument();
    expect(screen.getByTestId("data-table-summary-row")).toBeInTheDocument();
  });

  it("is absent when there is nothing to total", () => {
    render(
      <DataTable
        data={[]}
        columns={columns}
        summaryRow={{ cells: { debit: () => "d" } }}
      />,
    );

    expect(screen.queryByTestId("data-table-summary-row")).toBeNull();
  });

  it("fails loudly when a cell names no column", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() =>
      render(
        <DataTable
          data={data}
          columns={columns}
          summaryRow={{ cells: { debt: () => "typo" } }}
        />,
      ),
    ).toThrow(/summaryRow.*"debt"/);
    spy.mockRestore();
  });
});
