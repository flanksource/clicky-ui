import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  DataTable,
  type DataTableColumn,
  type DataTableSelectionAction,
} from "./DataTable";
import { SelectionActionBar } from "./SelectionActionBar";

type Row = { id: string; name: string };

const columns: DataTableColumn<Row>[] = [{ key: "name", label: "Name" }];

const groups: Record<string, Row[]> = {
  pending: [
    { id: "p1", name: "pending-one" },
    { id: "p2", name: "pending-two" },
  ],
  approved: [{ id: "a1", name: "approved-one" }],
};

function approve(onSelect = vi.fn()): DataTableSelectionAction<Row> {
  return { id: "approve", label: "Approve", onSelect };
}

describe("DataTable selectionBar", () => {
  it("renders the built-in bar for descriptor actions by default", () => {
    render(
      <DataTable
        data={groups.pending!}
        columns={columns}
        getRowId={(row) => row.id}
        rowSelection={{ selectedRowIds: ["p1"], onSelectionChange: vi.fn() }}
        selectionActions={[approve()]}
      />,
    );

    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
  });

  it("selectionBar={false} suppresses the built-in bar but keeps selection working", () => {
    const onSelectionChange = vi.fn();
    render(
      <DataTable
        data={groups.pending!}
        columns={columns}
        getRowId={(row) => row.id}
        rowSelection={{ selectedRowIds: ["p1"], onSelectionChange }}
        selectionBar={false}
      />,
    );

    expect(screen.queryByTestId("data-table-selection-actions")).toBeNull();
    expect(screen.queryByTestId("data-table-selection-count")).toBeNull();

    fireEvent.click(screen.getByRole("checkbox", { name: "Select row p2" }));
    expect(onSelectionChange).toHaveBeenCalledWith(
      ["p1", "p2"],
      groups.pending,
    );
  });

  it("rejects selectionBar={false} together with selectionActions", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() =>
      render(
        <DataTable
          data={groups.pending!}
          columns={columns}
          getRowId={(row) => row.id}
          rowSelection={{ selectedRowIds: ["p1"], onSelectionChange: vi.fn() }}
          selectionBar={false}
          selectionActions={[approve()]}
        />,
      ),
    ).toThrow(/selectionBar.*false.*selectionActions/);
    spy.mockRestore();
  });

  it("lets one standalone SelectionActionBar act on the selection of several tables", () => {
    const onApprove = vi.fn();

    function Page() {
      const [selected, setSelected] = useState<Record<string, string[]>>({});
      const ids = Object.values(selected).flat();
      return (
        <>
          {Object.entries(groups).map(([group, rows]) => (
            <section key={group} aria-label={group}>
              <DataTable
                data={rows}
                columns={columns}
                getRowId={(row) => row.id}
                selectionBar={false}
                rowSelection={{
                  selectedRowIds: selected[group] ?? [],
                  onSelectionChange: (next) =>
                    setSelected((current) => ({ ...current, [group]: next })),
                }}
              />
            </section>
          ))}
          {ids.length > 0 ? (
            <SelectionActionBar<Row>
              actions={[approve(onApprove)]}
              context={{
                selectedRowIds: ids,
                selectedRows: [],
                clearSelection: () => setSelected({}),
              }}
            />
          ) : null}
        </>
      );
    }

    render(<Page />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select row p1" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Select row a1" }));

    expect(screen.getAllByTestId("data-table-selection-count")).toHaveLength(1);
    expect(screen.getByTestId("data-table-selection-count")).toHaveTextContent(
      "2 selected",
    );

    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onApprove).toHaveBeenCalledOnce();
    expect(onApprove.mock.calls[0]![0].selectedRowIds).toEqual(["p1", "a1"]);
  });
});
