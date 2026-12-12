import { StrictMode, useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { LazyGroupNode, LazyGroupPage, LazyGroupPath, LazyGroupRequest } from "./DataTable.grouping";
import { lazyGroupPathKey, lazyGroupScopeId } from "./DataTable.grouping";
import type { DataTableColumn } from "./DataTable";
import { LazyGroupTree, type LazyGroupTreeProps } from "./LazyGroupTree";

type Row = { id: string; name: string; status: string };

const ROWS: Row[] = [
  ...["p1", "p2", "p3", "p4", "p5"].map((id) => ({ id, name: `req-${id}`, status: "pending" })),
  ...["a1", "a2"].map((id) => ({ id, name: `req-${id}`, status: "approved" })),
];
const columns: DataTableColumn<Row>[] = [{ key: "name", label: "Request" }];

type Call = { path: LazyGroupPath; cursor: string | undefined; page: number; pageSize: number; signal: AbortSignal };

/** A host whose first level groups by status and whose second level is the rows. */
function twoLevelHost({ pageSize = 2, gate }: { pageSize?: number; gate?: () => Promise<void> } = {}) {
  const calls: Call[] = [];
  const loadGroup = vi.fn(async (path: LazyGroupPath, request: LazyGroupRequest): Promise<LazyGroupPage<Row, { running: number }>> => {
    calls.push({ path, ...request });
    await gate?.();
    if (path.length === 0) {
      const groups: LazyGroupNode<{ running: number }>[] = ["pending", "approved"].map((status) => ({
        key: status,
        label: status[0]!.toUpperCase() + status.slice(1),
        count: ROWS.filter((row) => row.status === status).length,
        meta: { running: status === "pending" ? 125 : 40 },
      }));
      return { kind: "groups", groups, total: groups.length };
    }
    const all = ROWS.filter((row) => row.status === path[0]);
    const start = request.cursor ? Number(request.cursor) : request.page * request.pageSize;
    const slice = all.slice(start, start + request.pageSize);
    const end = start + slice.length;
    return { kind: "rows", rows: slice, total: all.length, ...(end < all.length ? { nextCursor: String(end) } : {}) };
  });
  return { loadGroup, calls, pageSize };
}

function Tree(props: Partial<LazyGroupTreeProps<Row, { running: number }>> & { host: ReturnType<typeof twoLevelHost> }) {
  const { host, ...rest } = props;
  return (
    <LazyGroupTree<Row, { running: number }>
      loadGroup={host.loadGroup}
      refreshKey="v1"
      pageSize={host.pageSize}
      columns={columns}
      getRowId={(row) => row.id}
      noun="requests"
      {...rest}
    />
  );
}

const rowNames = () => screen.queryAllByRole("row").slice(1).map((row) => row.textContent);
const header = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });

describe("LazyGroupTree", () => {
  it("loads only the root groups and shows each group's count without fetching its children", async () => {
    const host = twoLevelHost();
    render(<Tree host={host} />);
    expect(await screen.findByRole("button", { name: /Pending/ })).toHaveTextContent("5 requests");
    expect(header("Approved")).toHaveTextContent("2 requests");
    expect(host.loadGroup).toHaveBeenCalledTimes(1);
    expect(host.calls[0]).toMatchObject({ path: [], cursor: undefined, page: 0, pageSize: 2 });
    expect(header("Pending")).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("still loads under StrictMode, whose simulated unmount aborts the first request", async () => {
    const host = twoLevelHost();
    render(<StrictMode><Tree host={host} defaultExpanded /></StrictMode>);
    expect(await screen.findByText("req-p1")).toBeInTheDocument();
    expect(await screen.findByText("req-a1")).toBeInTheDocument();
  });

  it("loads a group's first page when it opens, addressing it by its path", async () => {
    const host = twoLevelHost();
    render(<Tree host={host} />);
    fireEvent.click(await screen.findByRole("button", { name: /Pending/ }));
    expect(await screen.findByText("req-p1")).toBeInTheDocument();
    expect(rowNames()).toEqual(["req-p1", "req-p2"]);
    expect(host.calls.at(-1)).toMatchObject({ path: ["pending"], cursor: undefined, page: 0, pageSize: 2 });
    expect(header("Pending")).toHaveAttribute("aria-expanded", "true");
  });

  it("pages a group on its own: load more appends rows, sends the cursor, and disappears when complete", async () => {
    const host = twoLevelHost();
    render(<Tree host={host} />);
    fireEvent.click(await screen.findByRole("button", { name: /Pending/ }));
    await screen.findByText("req-p1");
    const more = screen.getByRole("button", { name: "Load more in Pending" });
    expect(more).toHaveTextContent("2 of 5 loaded");
    fireEvent.click(more);
    await waitFor(() => expect(rowNames()).toEqual(["req-p1", "req-p2", "req-p3", "req-p4"]));
    expect(host.calls.at(-1)).toMatchObject({ path: ["pending"], cursor: "2", page: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Load more in Pending" }));
    await waitFor(() => expect(rowNames()).toHaveLength(5));
    expect(host.calls.at(-1)).toMatchObject({ cursor: "4", page: 2 });
    expect(screen.queryByRole("button", { name: /Load more/ })).toBeNull();
  });

  it("does not refetch a group that was collapsed and opened again", async () => {
    const host = twoLevelHost();
    render(<Tree host={host} />);
    fireEvent.click(await screen.findByRole("button", { name: /Approved/ }));
    await screen.findByText("req-a1");
    fireEvent.click(header("Approved"));
    expect(screen.queryByText("req-a1")).toBeNull();
    fireEvent.click(header("Approved"));
    expect(screen.getByText("req-a1")).toBeInTheDocument();
    expect(host.loadGroup).toHaveBeenCalledTimes(2);
  });

  it("nests sub-groups to any depth and addresses leaves by the full path", async () => {
    const loadGroup = vi.fn(async (path: LazyGroupPath): Promise<LazyGroupPage<Row>> => {
      if (path.length < 2) return { kind: "groups", groups: [{ key: `${path.join("/")}g`, label: `G${path.length}`, count: 1 }], total: 1 };
      return { kind: "rows", rows: [{ id: "x", name: "leaf-row", status: "s" }], total: 1 };
    });
    render(<LazyGroupTree<Row> loadGroup={loadGroup} refreshKey="v" columns={columns} getRowId={(row) => row.id} />);
    fireEvent.click(await screen.findByRole("button", { name: /G0/ }));
    fireEvent.click(await screen.findByRole("button", { name: /G1/ }));
    expect(await screen.findByText("leaf-row")).toBeInTheDocument();
    expect(loadGroup.mock.calls.map(([path]) => path)).toEqual([[], ["g"], ["g", "gg"]]);
  });

  it("renders a root that returns rows as one ungrouped table", async () => {
    const loadGroup = vi.fn(async (): Promise<LazyGroupPage<Row>> => ({ kind: "rows", rows: ROWS.slice(0, 2), total: 2 }));
    render(<LazyGroupTree<Row> loadGroup={loadGroup} refreshKey="v" columns={columns} getRowId={(row) => row.id} />);
    expect(await screen.findByText("req-p1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Expand|Collapse/ })).toBeNull();
  });

  it("says so when the filters match nothing", async () => {
    const loadGroup = vi.fn(async (): Promise<LazyGroupPage<Row>> => ({ kind: "groups", groups: [], total: 0 }));
    render(<LazyGroupTree<Row> loadGroup={loadGroup} refreshKey="v" columns={columns} getRowId={(row) => row.id} emptyMessage="Nothing matches" />);
    expect(await screen.findByText("Nothing matches")).toBeInTheDocument();
  });

  describe("expansion", () => {
    it("reports a toggle with the path key and keeps the group closed until a controlled host applies it", async () => {
      const onExpandedChange = vi.fn();
      const host = twoLevelHost();
      render(<Tree host={host} expanded={{}} onExpandedChange={onExpandedChange} />);
      fireEvent.click(await screen.findByRole("button", { name: /Pending/ }));
      expect(onExpandedChange).toHaveBeenCalledExactlyOnceWith({ [lazyGroupPathKey(["pending"])]: true });
      expect(header("Pending")).toHaveAttribute("aria-expanded", "false");
      expect(host.loadGroup).toHaveBeenCalledTimes(1);
    });

    it("opens exactly the groups the host's expanded record names, loading each", async () => {
      const host = twoLevelHost();
      render(<Tree host={host} expanded={{ [lazyGroupPathKey(["approved"])]: true }} onExpandedChange={vi.fn()} />);
      expect(await screen.findByText("req-a1")).toBeInTheDocument();
      expect(header("Approved")).toHaveAttribute("aria-expanded", "true");
      expect(header("Pending")).toHaveAttribute("aria-expanded", "false");
      expect(host.calls.map((call) => call.path)).toEqual([[], ["approved"]]);
    });

    it("lets defaultExpanded see the sibling count so a lone group can open itself", async () => {
      const loadGroup = vi.fn(async (path: LazyGroupPath): Promise<LazyGroupPage<Row>> =>
        path.length === 0
          ? { kind: "groups", groups: [{ key: "only", label: "Only", count: 1 }], total: 1 }
          : { kind: "rows", rows: [{ id: "r", name: "inside", status: "s" }], total: 1 });
      render(<LazyGroupTree<Row> loadGroup={loadGroup} refreshKey="v" columns={columns} getRowId={(row) => row.id} defaultExpanded={(_group, { siblings }) => siblings === 1} />);
      expect(await screen.findByText("inside")).toBeInTheDocument();
    });

    it("refuses controlled expansion without onExpandedChange", () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      expect(() => render(<Tree host={twoLevelHost()} expanded={{}} />)).toThrow("requires onExpandedChange");
      consoleError.mockRestore();
    });
  });

  describe("refreshing", () => {
    function Refreshing({ host }: { host: ReturnType<typeof twoLevelHost> }) {
      const [key, setKey] = useState("v1");
      return (
        <>
          <button onClick={() => setKey("v2")}>filter</button>
          <Tree host={host} refreshKey={key} />
        </>
      );
    }

    it("keeps the open group and its rows on screen while a new refreshKey refetches, then swaps in the result", async () => {
      const releases: Array<() => void> = [];
      let hold = false;
      const host = twoLevelHost({ gate: () => (hold ? new Promise<void>((resolve) => { releases.push(resolve); }) : Promise.resolve()) });
      render(<Refreshing host={host} />);
      fireEvent.click(await screen.findByRole("button", { name: /Pending/ }));
      await screen.findByText("req-p1");

      hold = true;
      fireEvent.click(screen.getByText("filter"));
      await waitFor(() => expect(host.calls.length).toBeGreaterThan(3));
      expect(header("Pending")).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText("req-p1")).toBeInTheDocument();
      expect(screen.getByRole("group", { name: "Pending" })).toHaveAttribute("aria-busy", "true");

      hold = false;
      await act(async () => { releases.forEach((release) => release()); });
      await waitFor(() => expect(screen.getByRole("group", { name: "Pending" })).not.toHaveAttribute("aria-busy", "true"));
      expect(header("Pending")).toHaveAttribute("aria-expanded", "true");
    });

    it("refetches only what is open and loads a collapsed group fresh when it next opens", async () => {
      const host = twoLevelHost();
      render(<Refreshing host={host} />);
      fireEvent.click(await screen.findByRole("button", { name: /Pending/ }));
      await screen.findByText("req-p1");
      fireEvent.click(await screen.findByRole("button", { name: /Approved/ }));
      await screen.findByText("req-a1");
      fireEvent.click(header("Approved"));
      const before = host.calls.length;

      fireEvent.click(screen.getByText("filter"));
      await waitFor(() => expect(host.calls.length).toBe(before + 2));
      expect(host.calls.slice(before).map((call) => call.path).sort()).toEqual([[], ["pending"]].sort());

      fireEvent.click(header("Approved"));
      await waitFor(() => expect(host.calls.length).toBe(before + 3));
      expect(host.calls.at(-1)?.path).toEqual(["approved"]);
    });

    it("restarts a refreshed group at its first page", async () => {
      const host = twoLevelHost();
      render(<Refreshing host={host} />);
      fireEvent.click(await screen.findByRole("button", { name: /Pending/ }));
      await screen.findByText("req-p1");
      fireEvent.click(screen.getByRole("button", { name: "Load more in Pending" }));
      await waitFor(() => expect(rowNames()).toHaveLength(4));
      fireEvent.click(screen.getByText("filter"));
      await waitFor(() => expect(host.calls.filter((call) => call.path[0] === "pending").at(-1)).toMatchObject({ path: ["pending"], page: 0, cursor: undefined }));
      await waitFor(() => expect(rowNames()).toHaveLength(2));
    });
  });

  describe("failures", () => {
    it("shows a load error with a retry that asks again", async () => {
      let fail = true;
      const loadGroup = vi.fn(async (): Promise<LazyGroupPage<Row>> => {
        if (fail) throw new Error("groups unavailable");
        return { kind: "rows", rows: ROWS.slice(0, 1), total: 1 };
      });
      render(<LazyGroupTree<Row> loadGroup={loadGroup} refreshKey="v" columns={columns} getRowId={(row) => row.id} />);
      expect(await screen.findByRole("alert")).toHaveTextContent("groups unavailable");
      fail = false;
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(await screen.findByText("req-p1")).toBeInTheDocument();
      expect(loadGroup).toHaveBeenCalledTimes(2);
    });

    it("keeps loaded rows when load more fails and offers the retry beside them", async () => {
      const host = twoLevelHost();
      render(<Tree host={host} />);
      fireEvent.click(await screen.findByRole("button", { name: /Pending/ }));
      await screen.findByText("req-p1");
      host.loadGroup.mockRejectedValueOnce(new Error("page two failed"));
      fireEvent.click(screen.getByRole("button", { name: "Load more in Pending" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("page two failed");
      expect(rowNames()).toEqual(["req-p1", "req-p2"]);
    });

    it("reports a host that says more exists but returns nothing instead of looping", async () => {
      const loadGroup = vi.fn(async (): Promise<LazyGroupPage<Row>> => ({ kind: "rows", rows: [], total: 3 }));
      render(<LazyGroupTree<Row> loadGroup={loadGroup} refreshKey="v" columns={columns} getRowId={(row) => row.id} />);
      expect(await screen.findByRole("alert")).toHaveTextContent("returned no children");
      expect(loadGroup).toHaveBeenCalledTimes(1);
    });

    it("aborts in-flight requests when the tree unmounts", async () => {
      let signal: AbortSignal | undefined;
      const loadGroup = vi.fn((_path: LazyGroupPath, request: LazyGroupRequest) => {
        signal = request.signal;
        return new Promise<LazyGroupPage<Row>>(() => {});
      });
      const { unmount } = render(<LazyGroupTree<Row> loadGroup={loadGroup} refreshKey="v" columns={columns} getRowId={(row) => row.id} />);
      await waitFor(() => expect(signal).toBeDefined());
      expect(signal?.aborted).toBe(false);
      unmount();
      expect(signal?.aborted).toBe(true);
    });
  });

  describe("group meta", () => {
    it("renders the host's meta for each group next to its header, outside the toggle", async () => {
      const renderGroupMeta = vi.fn((group: LazyGroupNode<{ running: number }>) => <span data-testid={`meta-${group.key}`}>{group.meta?.running} total</span>);
      render(<Tree host={twoLevelHost()} renderGroupMeta={renderGroupMeta} />);
      const meta = await screen.findByTestId("meta-pending");
      expect(meta).toHaveTextContent("125 total");
      expect(screen.getByTestId("meta-approved")).toHaveTextContent("40 total");
      expect(meta.closest("button")).toBeNull();
      expect(renderGroupMeta.mock.calls[0]![1]).toMatchObject({ path: ["pending"], depth: 0 });
    });

    it("places meta after the count with metaAlign start and at the trailing edge by default", async () => {
      const renderGroupMeta = (group: LazyGroupNode<{ running: number }>) => <span data-testid={`meta-${group.key}`}>m</span>;
      const { rerender } = render(<Tree host={twoLevelHost()} renderGroupMeta={renderGroupMeta} />);
      expect((await screen.findByTestId("meta-pending")).parentElement).toHaveClass("ml-auto");
      rerender(<Tree host={twoLevelHost()} renderGroupMeta={renderGroupMeta} metaAlign="start" />);
      expect(screen.getByTestId("meta-pending").parentElement).not.toHaveClass("ml-auto");
    });
  });

  describe("selection", () => {
    function selectionHost(extra: Record<string, unknown> = {}) {
      const onSelectionChange = vi.fn();
      const onSelectScope = vi.fn();
      return {
        onSelectionChange,
        onSelectScope,
        selection: { selectedRowIds: [] as string[], onSelectionChange, onSelectScope, matchedTotal: 7, noun: "requests", ...extra },
      };
    }

    it("gives each leaf its own table without its own bulk bar, and selects rows through the shared callback", async () => {
      const { selection, onSelectionChange } = selectionHost();
      render(<Tree host={twoLevelHost()} selection={selection} />);
      fireEvent.click(await screen.findByRole("button", { name: /Pending/ }));
      await screen.findByText("req-p1");
      fireEvent.click(screen.getByRole("checkbox", { name: "Select row p2" }));
      expect(onSelectionChange).toHaveBeenCalledWith(["p2"], [ROWS[1]]);
      expect(screen.queryByTestId("data-table-selection-actions")).toBeNull();
    });

    it("offers the group's scope before the whole matched set once the loaded page is selected", async () => {
      const { selection, onSelectScope } = selectionHost({ selectedRowIds: ["p1", "p2"] });
      render(<Tree host={twoLevelHost()} selection={selection} />);
      fireEvent.click(await screen.findByRole("button", { name: /Pending/ }));
      await screen.findByText("req-p1");
      const notice = await screen.findByTestId("data-table-selection-scope");
      expect(notice).toHaveTextContent("2 of 7 requests selected.");
      fireEvent.click(within(notice).getByRole("button", { name: "Select all 5 in Pending" }));
      expect(onSelectScope).toHaveBeenCalledExactlyOnceWith({ id: lazyGroupScopeId(["pending"]), path: ["pending"], total: 5 });
    });

    it("offers the whole matched set when the group is no narrower than it", async () => {
      const { selection, onSelectScope } = selectionHost({ selectedRowIds: ["a1", "a2"], matchedTotal: 2 });
      render(<Tree host={twoLevelHost()} selection={selection} />);
      fireEvent.click(await screen.findByRole("button", { name: /Approved/ }));
      await screen.findByText("req-a1");
      expect(screen.getByTestId("data-table-selection-scope")).toHaveTextContent("All 2 requests selected.");
      expect(screen.queryByRole("button", { name: /Select all/ })).toBeNull();
      expect(onSelectScope).not.toHaveBeenCalled();
    });

    it("climbs from the group to its parents to everything matched", async () => {
      const loadGroup = vi.fn(async (path: LazyGroupPath): Promise<LazyGroupPage<Row>> => {
        if (path.length === 0) return { kind: "groups", groups: [{ key: "pending", label: "Pending", count: 6 }], total: 1 };
        if (path.length === 1) return { kind: "groups", groups: [{ key: "2025", label: "2025", count: 3 }], total: 1 };
        return { kind: "rows", rows: [{ id: "r1", name: "only-row", status: "s" }], total: 3, nextCursor: "1" };
      });
      const onSelectScope = vi.fn();
      render(
        <LazyGroupTree<Row>
          loadGroup={loadGroup}
          refreshKey="v"
          columns={columns}
          getRowId={(row) => row.id}
          defaultExpanded
          selection={{ selectedRowIds: ["r1"], onSelectionChange: vi.fn(), onSelectScope, matchedTotal: 10, noun: "requests" }}
        />,
      );
      await screen.findByText("only-row");
      const notice = screen.getByTestId("data-table-selection-scope");
      expect(notice).toHaveTextContent("1 of 10 requests selected.");
      // The table only offers the next scope after the visible rows are all selected, which they are: one row.
      fireEvent.click(within(notice).getByRole("button", { name: "Select all 3 in 2025" }));
      expect(onSelectScope).toHaveBeenLastCalledWith({ id: lazyGroupScopeId(["pending", "2025"]), path: ["pending", "2025"], total: 3 });
    });

    it("shows the selected group scope on that group's table only", async () => {
      const { selection } = selectionHost({ selectedScopeId: lazyGroupScopeId(["pending"]) });
      render(<Tree host={twoLevelHost()} selection={selection} defaultExpanded />);
      await screen.findByText("req-p1");
      await screen.findByText("req-a1");
      const notices = screen.getAllByTestId("data-table-selection-scope");
      expect(notices).toHaveLength(1);
      expect(notices[0]).toHaveTextContent("5 of 7 requests selected.");
    });

    it("shows the all-matched scope on every open table", async () => {
      const { selection } = selectionHost({ selectedScopeId: "all" });
      render(<Tree host={twoLevelHost()} selection={selection} defaultExpanded />);
      await screen.findByText("req-p1");
      await screen.findByText("req-a1");
      expect(screen.getAllByTestId("data-table-selection-scope")).toHaveLength(2);
    });

    it("lets the host's renderLeaf wrap the prepared table props", async () => {
      const renderLeaf = vi.fn((leaf: { path: LazyGroupPath; tableProps: { data: Row[] } }) => <p data-testid="leaf">{leaf.path.join("/")}:{leaf.tableProps.data.length}</p>);
      render(<Tree host={twoLevelHost()} renderLeaf={renderLeaf} />);
      fireEvent.click(await screen.findByRole("button", { name: /Pending/ }));
      expect(await screen.findByTestId("leaf")).toHaveTextContent("pending:2");
    });
  });
});
