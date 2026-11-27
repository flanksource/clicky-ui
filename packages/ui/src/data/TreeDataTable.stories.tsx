import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import type { SortState } from "../hooks/use-sort";
import { TreeDataTable } from "./TreeDataTable";

type Node = { id: string; permission: string; group: string; change: string; status: string; children?: Node[] };

const ROOTS: Node[] = [
  { id: "company", permission: "Company", group: "", change: "", status: "2 ready · 1 conflict", children: [
    { id: "acme", permission: "Acme Insurance", group: "", change: "", status: "2 ready · 1 conflict", children: [
      { id: "acme-page", permission: "Policy page", group: "Operators", change: "Absent → Y", status: "ready" },
      { id: "acme-run", permission: "Run payment", group: "Finance", change: "Y → Absent", status: "ready" },
      { id: "acme-mask", permission: "Tax number mask", group: "Audit", change: "01 → 03", status: "conflict" },
    ] },
  ] },
  { id: "plan", permission: "Plan", group: "", change: "", status: "1 applied", children: [
    { id: "gold-field", permission: "Gold plan premium", group: "Support", change: "Absent → 02", status: "applied" },
  ] },
];

const meta = {
  title: "Data/TreeDataTable",
  component: TreeDataTable<Node>,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "A DataTable whose rows form a tree. Parents and leaves share the columns; `treeColumn` carries the indent and the expand/collapse chevron. Tree order is the row order, so the table never sorts or groups rows itself; a host that orders siblings can pass a controlled `sort` + `onSortChange` for clickable headers.",
      },
    },
  },
  args: {
    roots: ROOTS,
    treeColumn: "permission",
    columns: [
      { key: "permission", label: "Permission" },
      { key: "group", label: "Group" },
      { key: "change", label: "Reference → Target" },
      { key: "status", label: "Status" },
    ],
    getChildren: (node: Node) => node.children,
    getKey: (node: Node) => node.id,
    getAriaLabel: (node: Node) => node.permission,
    defaultExpanded: (node: Node) => node.status.includes("conflict"),
  },
} satisfies Meta<typeof TreeDataTable<Node>>;

export default meta;
type Story = StoryObj<typeof meta>;

// The host owns the order: it re-sorts siblings and the table only shows the header state.
function sortSiblings(nodes: Node[], sort: SortState | null): Node[] {
  const ordered = nodes.map((node) => (node.children ? { ...node, children: sortSiblings(node.children, sort) } : node));
  if (!sort) return ordered;
  const key = sort.key as keyof Node & string;
  const direction = sort.dir === "asc" ? 1 : -1;
  return ordered.sort((a, b) => String(a[key] ?? "").localeCompare(String(b[key] ?? "")) * direction);
}

function ControlledSortDemo() {
  const [sort, setSort] = useState<SortState | null>(null);
  return (
    <TreeDataTable<Node>
      roots={sortSiblings(ROOTS, sort)}
      treeColumn="permission"
      columns={[
        { key: "permission", label: "Permission", sortable: true },
        { key: "group", label: "Group", sortable: true },
        { key: "status", label: "Status", sortable: true },
        { key: "change", label: "Reference → Target", sortable: false },
      ]}
      getChildren={(node) => node.children}
      getKey={(node) => node.id}
      getAriaLabel={(node) => node.permission}
      defaultExpanded
      sort={sort}
      onSortChange={setSort}
    />
  );
}

export const ControlledSort: Story = {
  render: () => <ControlledSortDemo />,
  parameters: {
    docs: {
      description: {
        story:
          "With `sort` + `onSortChange` the headers become clickable, but the table never reorders rows: the host sorts siblings in `roots`, so children stay under their parent.",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const names = () => canvas.getAllByRole("row").slice(1).map((row) => row.querySelector("td")?.textContent);
    await userEvent.click(canvas.getByRole("button", { name: /Permission/ }));
    await userEvent.click(canvas.getByRole("button", { name: /Permission/ }));
    await expect(names().slice(0, 2)).toEqual(["Plan", "Gold plan premium"]);
  },
};

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Tax number mask")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Expand Plan" }));
    await expect(canvas.getByText("Gold plan premium")).toBeInTheDocument();
  },
};
