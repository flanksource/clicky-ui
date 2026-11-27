import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SortState } from "../hooks/use-sort";
import { DataTable, type DataTableColumn } from "./DataTable";

type Row = { id: string; service: string; restarts: number };

const rows: Row[] = [
  { id: "worker", service: "worker", restarts: 9 },
  { id: "api", service: "api", restarts: 10 },
  { id: "cron", service: "cron", restarts: 2 },
];

const columns: DataTableColumn<Row>[] = [
  { key: "service", label: "Service" },
  { key: "restarts", label: "Restarts" },
  { key: "note", label: "Note", sortable: false },
];

const header = (name: string) => screen.getByRole("columnheader", { name: new RegExp(name) });
const bodyRows = () => screen.getAllByRole("row").slice(1);

describe("DataTable aria-sort", () => {
  it("marks sortable headers none until one is sorted, and leaves unsortable headers unmarked", () => {
    render(<DataTable<Row> data={rows} columns={columns} getRowId={(row) => row.id} />);
    expect(header("Service")).toHaveAttribute("aria-sort", "none");
    expect(header("Restarts")).toHaveAttribute("aria-sort", "none");
    expect(header("Note")).not.toHaveAttribute("aria-sort");
  });

  it("follows the uncontrolled sort through ascending, descending and back to none", () => {
    render(<DataTable<Row> data={rows} columns={columns} getRowId={(row) => row.id} />);
    const sortButton = () => header("Restarts").querySelector("button")!;

    fireEvent.click(sortButton());
    expect(header("Restarts")).toHaveAttribute("aria-sort", "ascending");
    expect(header("Service")).toHaveAttribute("aria-sort", "none");

    fireEvent.click(sortButton());
    expect(header("Restarts")).toHaveAttribute("aria-sort", "descending");

    fireEvent.click(sortButton());
    expect(header("Restarts")).toHaveAttribute("aria-sort", "none");
  });

  it("reflects a controlled manual sort without reordering the rows", () => {
    function Controlled() {
      const [sort, setSort] = useState<SortState | null>({ key: "service", dir: "desc" });
      return <DataTable<Row> data={rows} columns={columns} getRowId={(row) => row.id} sort={sort} onSortChange={setSort} manualSort />;
    }
    render(<Controlled />);
    expect(header("Service")).toHaveAttribute("aria-sort", "descending");
    expect(bodyRows().map((row) => row.querySelector("td")?.textContent)).toEqual(["worker", "api", "cron"]);

    fireEvent.click(header("Service").querySelector("button")!);
    expect(header("Service")).toHaveAttribute("aria-sort", "none");
  });
});

describe("DataTable selectedRowId", () => {
  it("leaves rows without aria-selected when no row is selected through selectedRowId", () => {
    render(<DataTable<Row> data={rows} columns={columns} getRowId={(row) => row.id} />);
    bodyRows().forEach((row) => expect(row).not.toHaveAttribute("aria-selected"));
  });

  it("marks exactly the selected row aria-selected and gives it the selected background", () => {
    render(<DataTable<Row> data={rows} columns={columns} getRowId={(row) => row.id} selectedRowId="api" />);
    const flags = bodyRows().map((row) => [row.querySelector("td")?.textContent, row.getAttribute("aria-selected"), row.classList.contains("bg-accent/50")]);
    expect(flags).toEqual([
      ["worker", "false", false],
      ["api", "true", true],
      ["cron", "false", false],
    ]);
  });

  it("reports every row unselected for null, and follows the id as it changes", () => {
    const { rerender } = render(<DataTable<Row> data={rows} columns={columns} getRowId={(row) => row.id} selectedRowId={null} />);
    expect(bodyRows().map((row) => row.getAttribute("aria-selected"))).toEqual(["false", "false", "false"]);

    rerender(<DataTable<Row> data={rows} columns={columns} getRowId={(row) => row.id} selectedRowId="cron" />);
    expect(bodyRows().map((row) => row.getAttribute("aria-selected"))).toEqual(["false", "false", "true"]);
  });

  it("keeps the checkbox selection and the single selected row independent", () => {
    render(
      <DataTable<Row>
        data={rows}
        columns={columns}
        getRowId={(row) => row.id}
        selectedRowId="api"
        rowSelection={{ selectedRowIds: ["cron"], onSelectionChange: () => {} }}
      />,
    );
    expect(bodyRows().map((row) => [row.getAttribute("aria-selected"), row.classList.contains("bg-accent/50")])).toEqual([
      ["false", false],
      ["true", true],
      ["false", true],
    ]);
  });
});
