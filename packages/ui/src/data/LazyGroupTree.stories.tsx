import type { Meta, StoryObj } from "@storybook/react-vite";
import { useCallback, useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import type { TreeExpansion } from "../lib/tree-rows";
import type { DataTableColumn } from "./DataTable";
import { lazyGroupPathKey, parseLazyGroupScopeId, type LazyGroupNode, type LazyGroupPage, type LazyGroupPath, type LazyGroupRequest } from "./DataTable.grouping";
import { DataTableGroupByPicker } from "./DataTableGroupingControls";
import { LazyGroupTree } from "./LazyGroupTree";
import { SelectionActionBar } from "./SelectionActionBar";

type Request = { id: string; title: string; status: string; ledger: string; amount: number };
type Totals = { amount: number };

const STATUSES = ["pending", "approved"] as const;
const LEDGERS = ["Operating", "Payroll"] as const;
// Pending rows are the even ids that are not multiples of five; Payroll is every third.
const REQUESTS: Request[] = Array.from({ length: 36 }, (_, index) => ({
  id: `req-${String(index + 1).padStart(2, "0")}`,
  title: `Invoice ${1000 + index}`,
  status: index % 5 === 0 ? "rejected" : STATUSES[index % 2]!,
  ledger: LEDGERS[index % 3 === 0 ? 1 : 0]!,
  amount: 100 + index * 25,
}));

const FIELDS = [
  { value: "status", label: "Status" },
  { value: "ledger", label: "Ledger" },
];

const columns: DataTableColumn<Request>[] = [
  { key: "title", label: "Request" },
  { key: "status", label: "Status" },
  { key: "ledger", label: "Ledger" },
  { key: "amount", label: "Amount", align: "right" },
];

const label = (value: string) => value[0]!.toUpperCase() + value.slice(1);
const inGroup = (row: Request, path: LazyGroupPath, groupBy: readonly string[]) =>
  path.every((key, depth) => String(row[groupBy[depth] as keyof Request]) === key);

/** A stand-in for the server: groups by `groupBy` (outermost first) and pages every level. */
function fakeServer(groupBy: readonly string[], latencyMs: number) {
  return async (path: LazyGroupPath, request: LazyGroupRequest): Promise<LazyGroupPage<Request, Totals>> => {
    await new Promise((resolve) => setTimeout(resolve, latencyMs));
    request.signal.throwIfAborted();
    const scoped = REQUESTS.filter((row) => inGroup(row, path, groupBy));
    if (path.length < groupBy.length) {
      const field = groupBy[path.length] as keyof Request;
      const keys = [...new Set(scoped.map((row) => String(row[field])))];
      const groups: LazyGroupNode<Totals>[] = keys.map((key) => {
        const members = scoped.filter((row) => String(row[field]) === key);
        return { key, label: label(key), count: members.length, meta: { amount: members.reduce((sum, row) => sum + row.amount, 0) } };
      });
      return { kind: "groups", groups, total: groups.length };
    }
    const start = request.page * request.pageSize;
    return { kind: "rows", rows: scoped.slice(start, start + request.pageSize), total: scoped.length };
  };
}

const meta = {
  title: "Data/LazyGroupTree",
  component: LazyGroupTree<Request, Totals>,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "A server-side group tree. The host returns groups as `{ key, label, count, meta }` and each group's children (sub-groups or rows) lazily through `loadGroup(path, { cursor, page, pageSize, signal })`. Every group pages on its own with Load more, expansion is controlled through `expanded` / `onExpandedChange` (so it can live in the URL), a changed `refreshKey` refetches open groups while keeping their old rows on screen, and `selection` wires each leaf's select-all to group scopes the host can resolve server-side.",
      },
    },
  },
} satisfies Meta<typeof LazyGroupTree<Request, Totals>>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LazyPagedGroups: Story = {
  args: {
    loadGroup: fakeServer(["status"], 40),
    refreshKey: "status",
    pageSize: 4,
    columns,
    getRowId: (row) => row.id,
    noun: "requests",
    renderGroupMeta: (group) => <span className="text-xs text-muted-foreground">{`$${group.meta?.amount.toLocaleString()} total`}</span>,
  },
  parameters: {
    docs: { description: { story: "Counts and running totals arrive with the groups; rows load only when a group opens, four at a time." } },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pending = await canvas.findByRole("button", { name: /^Pending/ });
    await expect(pending).toHaveTextContent("requests");
    await expect(canvas.queryByRole("table")).toBeNull();
    await userEvent.click(pending);
    await canvas.findByText("Invoice 1002");
    await expect(canvas.getAllByRole("row").length - 1).toBe(4);
    await userEvent.click(canvas.getByRole("button", { name: "Load more in Pending" }));
    await waitFor(() => expect(canvas.getAllByRole("row").length - 1).toBe(8));
  },
};

function ControlledDemo({ initialGroupBy, latencyMs }: { initialGroupBy: string[]; latencyMs: number }) {
  const [groupBy, setGroupBy] = useState(initialGroupBy);
  const [expanded, setExpanded] = useState<TreeExpansion>({ [lazyGroupPathKey(["pending"])]: true });
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [scopeId, setScopeId] = useState<string | undefined>();
  const loadGroup = useMemo(() => fakeServer(groupBy, latencyMs), [groupBy, latencyMs]);
  const onSelectionChange = useCallback((ids: string[]) => { setScopeId(undefined); setSelectedRowIds(ids); }, []);
  const scopeTotal = scopeId ? REQUESTS.filter((row) => inGroup(row, parseLazyGroupScopeId(scopeId), groupBy)).length : 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <DataTableGroupByPicker options={FIELDS} value={groupBy} onChange={setGroupBy} minLevels={1} />
        <SelectionActionBar<Request>
          actions={[{ id: "approve", label: "Approve", onSelect: () => {} }]}
          context={{
            selectedRowIds,
            selectedRows: [],
            ...(scopeId ? { selectedScope: { id: scopeId, total: scopeTotal } } : {}),
            clearSelection: () => onSelectionChange([]),
          }}
        />
      </div>
      <output data-testid="expanded" className="text-xs text-muted-foreground">{Object.keys(expanded).filter((key) => expanded[key]).join(" ")}</output>
      <LazyGroupTree<Request, Totals>
        loadGroup={loadGroup}
        refreshKey={groupBy.join(",")}
        pageSize={5}
        columns={columns}
        getRowId={(row) => row.id}
        noun="requests"
        expanded={expanded}
        onExpandedChange={setExpanded}
        renderGroupMeta={(group) => <span className="text-xs">{`$${group.meta?.amount.toLocaleString()}`}</span>}
        selection={{
          selectedRowIds,
          onSelectionChange,
          matchedTotal: REQUESTS.length,
          ...(scopeId ? { selectedScopeId: scopeId } : {}),
          onSelectScope: (scope) => { setSelectedRowIds([]); setScopeId(scope.id); },
        }}
      />
    </div>
  );
}

export const ControlledExpansionAndSelectionScopes: Story = {
  render: () => <ControlledDemo initialGroupBy={["status", "ledger"]} latencyMs={40} />,
  parameters: {
    docs: {
      description: {
        story:
          "The host owns expansion (mirrored above, as it would be in the URL) and one `SelectionActionBar`. Selecting a page offers the group's scope, then its parents, then everything matched; the host records the chosen scope id instead of fetching every row.",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("expanded")).toHaveTextContent(lazyGroupPathKey(["pending"]));
    await userEvent.click(await canvas.findByRole("button", { name: /^Operating/ }));
    await canvas.findByText("Invoice 1002");
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select all visible rows" }));
    const notice = await canvas.findByTestId("data-table-selection-scope");
    await expect(notice).toHaveTextContent(`5 of ${REQUESTS.length} requests selected.`);
    await userEvent.click(within(notice).getByRole("button", { name: /Select all \d+ in Operating/ }));
    await expect(await canvas.findByTestId("data-table-selection-scope")).toHaveTextContent(`of ${REQUESTS.length} requests selected.`);
    await expect(canvas.getAllByTestId("data-table-selection-scope")).toHaveLength(1);
  },
};

export const KeepsRowsWhileRefetching: Story = {
  render: () => <ControlledDemo initialGroupBy={["status"]} latencyMs={400} />,
  parameters: {
    docs: {
      description: {
        story:
          "Adding a group level changes `refreshKey`. The open Pending group keeps its rows and its expansion while the new tree loads, instead of collapsing to a spinner.",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Invoice 1002");
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: "Add group level" }), "ledger");
    await expect(canvas.getByText("Invoice 1002")).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: /^Pending/ })).toHaveAttribute("aria-expanded", "true");
    await canvas.findByRole("button", { name: /^Operating/ });
    await expect(canvas.queryByText("Invoice 1002")).toBeNull();
  },
};
