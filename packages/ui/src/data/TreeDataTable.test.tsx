import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import type { SortState } from "../hooks/use-sort";
import { TreeDataTable } from "./TreeDataTable";

type Node = { id: string; name: string; status: string; children?: Node[] };
const roots: Node[] = [
  { id: "acme", name: "Acme", status: "1 conflict", children: [
    { id: "policy", name: "Policy", status: "ready" },
    { id: "claim", name: "Claim", status: "conflict" },
  ] },
  { id: "globex", name: "Globex", status: "1 ready", children: [{ id: "quote", name: "Quote", status: "ready" }] },
];
const props = {
  roots,
  columns: [{ key: "name", label: "Permission" }, { key: "status", label: "Status" }],
  treeColumn: "name",
  getChildren: (node: Node) => node.children,
  getKey: (node: Node) => node.id,
  getAriaLabel: (node: Node) => node.name,
};
const names = () => screen.getAllByRole("row").slice(1).map((row) => row.querySelector("td")?.textContent);

describe("TreeDataTable", () => {
  it("disables header sorting so descendants stay beneath their parents", () => {
    render(<TreeDataTable {...props} defaultExpanded columns={props.columns.map((column) => ({ ...column, sortable: true }))} />);
    const headers = screen.getAllByRole("columnheader");
    expect(headers.map((header) => header.textContent)).toEqual(["Permission", "Status"]);
    headers.forEach((header) => fireEvent.click(header));
    expect(names()).toEqual(["Acme", "Policy", "Claim", "Globex", "Quote"]);
  });

  describe("controlled sort", () => {
    const sortable = props.columns.map((column) => ({ ...column, sortable: true }));
    const sortButton = (name: string) => screen.getByRole("button", { name: new RegExp(name) });

    it("reports a header click through onSortChange and, once the host feeds the sort back, still keeps the order of roots", () => {
      const onSortChange = vi.fn();
      function Stateful() {
        const [sort, setSort] = useState<SortState | null>(null);
        return <TreeDataTable {...props} defaultExpanded columns={sortable} sort={sort} onSortChange={(next) => { onSortChange(next); setSort(next); }} />;
      }
      render(<Stateful />);
      fireEvent.click(sortButton("Status"));
      expect(onSortChange).toHaveBeenCalledExactlyOnceWith({ key: "status", dir: "asc" });
      expect(sortButton("Status")).toHaveTextContent("↑");
      // Sorting these statuses ascending would put Globex before Claim and Policy, so a table that sorted itself would fail here.
      expect(names()).toEqual(["Acme", "Policy", "Claim", "Globex", "Quote"]);
    });

    it("shows the controlled direction without reordering rows itself", () => {
      render(<TreeDataTable {...props} defaultExpanded columns={sortable} sort={{ key: "status", dir: "desc" }} onSortChange={() => {}} />);
      expect(sortButton("Status")).toHaveTextContent("↓");
      expect(names()).toEqual(["Acme", "Policy", "Claim", "Globex", "Quote"]);
    });

    it("announces the controlled sort on its header and nothing on inert headers", () => {
      render(<TreeDataTable {...props} columns={sortable} sort={{ key: "status", dir: "desc" }} onSortChange={() => {}} />);
      expect(screen.getByRole("columnheader", { name: /Status/ })).toHaveAttribute("aria-sort", "descending");
      expect(screen.getByRole("columnheader", { name: /Permission/ })).toHaveAttribute("aria-sort", "none");
    });

    it("marks no header aria-sort while the tree orders its own rows", () => {
      render(<TreeDataTable {...props} />);
      screen.getAllByRole("columnheader").forEach((header) => expect(header).not.toHaveAttribute("aria-sort"));
    });

    it("passes selectedRowId through to the tree's row keys", () => {
      render(<TreeDataTable {...props} defaultExpanded selectedRowId="claim" />);
      const selected = screen.getAllByRole("row").slice(1).filter((row) => row.getAttribute("aria-selected") === "true");
      expect(selected.map((row) => row.querySelector("td")?.textContent)).toEqual(["Claim"]);
    });

    it("keeps a column the host marked unsortable inert", () => {
      const columns = [{ key: "name", label: "Permission", sortable: false }, { key: "status", label: "Status" }];
      render(<TreeDataTable {...props} columns={columns} sort={null} onSortChange={() => {}} />);
      expect(screen.queryByRole("button", { name: /Permission/ })).toBeNull();
      expect(sortButton("Status")).toBeInTheDocument();
    });

    it("refuses a sort without onSortChange and an onSortChange without sort", () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      expect(() => render(<TreeDataTable {...props} sort={null} />)).toThrow("sort and onSortChange");
      expect(() => render(<TreeDataTable {...props} onSortChange={() => {}} />)).toThrow("sort and onSortChange");
      consoleError.mockRestore();
    });
  });

  it("lists open subtrees in tree order with parents and leaves sharing columns", () => {
    render(<TreeDataTable {...props} defaultExpanded={(node) => node.id === "acme"} />);
    expect(names()).toEqual(["Acme", "Policy", "Claim", "Globex"]);
    expect(screen.getByText("1 conflict")).toBeInTheDocument();
  });

  it("indents leaves one step past their parent", () => {
    render(<TreeDataTable {...props} defaultExpanded />);
    const lead = (text: string) => screen.getByText(text).closest<HTMLElement>("[data-tree-depth]")!;
    expect([lead("Acme").style.paddingLeft, lead("Policy").style.paddingLeft]).toEqual(["0rem", "1.25rem"]);
    expect(lead("Policy").querySelector('[aria-hidden="true"]')).toHaveClass("size-4");
  });

  it("expands a parent from the tree column's chevron", () => {
    render(<TreeDataTable {...props} />);
    expect(names()).toEqual(["Acme", "Globex"]);
    fireEvent.click(screen.getByRole("button", { name: "Expand Globex" }));
    expect(names()).toEqual(["Acme", "Globex", "Quote"]);
  });

  it("toggles the tree without invoking the row action", () => {
    const onRowClick = vi.fn();
    render(<TreeDataTable {...props} onRowClick={onRowClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Expand Globex" }));
    expect(names()).toEqual(["Acme", "Globex", "Quote"]);
    expect(onRowClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Globex"));
    expect(onRowClick).toHaveBeenCalledOnce();
  });

  it("refuses a tree column that is not one of its columns", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<TreeDataTable {...props} treeColumn="missing" />)).toThrow('treeColumn "missing"');
    consoleError.mockRestore();
  });
});
