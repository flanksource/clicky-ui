import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  UiFileCode,
  UiFileSpreadsheet,
  UiFileText,
  UiJson,
  UiMarkdown,
} from "../icons";
import { ClickyTable, type ClickyColumn, type ClickyRow } from "./Clicky";
import type { DataTableMenuAction } from "./DataTable";

const columns: ClickyColumn[] = [
  { name: "service", label: "Service", sortable: true, grow: true },
  {
    name: "status",
    label: "Status",
    kind: "status",
    sortable: true,
    shrink: true,
  },
  {
    name: "labels",
    label: "Labels",
    kind: "tags",
    filterable: true,
    grow: true,
  },
];

const rows: ClickyRow[] = [
  {
    cells: {
      service: { kind: "text", text: "api" },
      status: { kind: "text", text: "healthy" },
      labels: {
        kind: "map",
        fields: [
          { name: "team", value: { kind: "text", text: "platform" } },
          { name: "tier", value: { kind: "text", text: "edge" } },
        ],
      },
    },
    detail: {
      kind: "code",
      language: "json",
      source: JSON.stringify({ requests: 12492, errors: 3 }, null, 2),
    },
  },
  {
    cells: {
      service: { kind: "text", text: "worker" },
      status: { kind: "text", text: "degraded" },
      labels: {
        kind: "list",
        items: [
          { kind: "text", text: "team=data" },
          { kind: "text", text: "queue=imports" },
        ],
      },
    },
    detail: {
      kind: "text",
      text: "Retry queue is above the warning threshold.",
    },
  },
];

const menuActions: DataTableMenuAction[] = [
  {
    id: "download-yaml",
    label: "YAML",
    icon: UiFileCode,
    iconClassName: "text-violet-600 dark:text-violet-400",
    onSelect: () => {
      console.info("Download YAML");
    },
  },
  {
    id: "download-json",
    label: "JSON",
    icon: UiJson,
    onSelect: () => {
      console.info("Download JSON");
    },
  },
  {
    id: "download-csv",
    label: "CSV",
    icon: UiFileSpreadsheet,
    iconClassName: "text-emerald-600 dark:text-emerald-400",
    onSelect: () => {
      console.info("Download CSV");
    },
  },
  {
    id: "download-pdf",
    label: "PDF",
    icon: UiFileText,
    iconClassName: "text-rose-600 dark:text-rose-400",
    onSelect: () => {
      console.info("Download PDF");
    },
  },
  {
    id: "download-markdown",
    label: "Markdown",
    icon: UiMarkdown,
    onSelect: () => {
      console.info("Download Markdown");
    },
  },
];

const meta: Meta<typeof ClickyTable> = {
  title: "Data/Clicky/Table",
  component: ClickyTable,
  args: {
    columns,
    rows,
    autoFilter: true,
  },
  argTypes: {
    onTableRowClick: { table: { disable: true } },
    getTableRowHref: { table: { disable: true } },
    isTableRowClickable: { table: { disable: true } },
    search: { table: { disable: true } },
    timeRange: { table: { disable: true } },
    externalFilters: { table: { disable: true } },
    pagination: { table: { disable: true } },
    menuActions: { table: { disable: true } },
  },
  parameters: {
    docs: {
      description: {
        component:
          "Lower-level Clicky table renderer. It maps Clicky columns and rows into DataTable while preserving Clicky cell renderers, details, filters, and runtime row handlers.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ClickyTable>;

export const Default: Story = {};

export const Empty: Story = {
  args: {
    rows: [],
  },
};

export const WithMenuActions: Story = {
  args: {
    menuActions,
  },
};

// `description` arrives with `maxWidthChars: 12`: the column stops at 12
// characters of the table's text instead of the default 288px cell cap, and the
// text truncates inside it. The Notes column declares nothing and keeps the cap.
export const WithMaxWidthChars: Story = {
  args: {
    columns: [
      { name: "service", label: "Service", shrink: true },
      { name: "description", label: "Description", maxWidthChars: 12 },
      { name: "notes", label: "Notes" },
    ],
    rows: [
      {
        cells: {
          service: { kind: "text", text: "api" },
          description: {
            kind: "text",
            text: "Serves public checkout and catalogue traffic",
            style: { maxWidth: 12 },
          },
          notes: { kind: "text", text: "Serves public checkout and catalogue traffic" },
        },
      },
      {
        cells: {
          service: { kind: "text", text: "worker" },
          description: {
            kind: "text",
            text: "Imports",
            style: { maxWidth: 12 },
          },
          notes: { kind: "text", text: "Short note" },
        },
      },
    ],
  },
};

// `owner` arrives with `defaultHidden: true`: it starts hidden, and the column
// menu lists it unchecked so a viewer can show it.
export const WithDefaultHiddenColumn: Story = {
  args: {
    columns: [
      ...columns,
      { name: "owner", label: "Owner", shrink: true, defaultHidden: true },
    ],
    rows: rows.map((row, index) => ({
      ...row,
      cells: {
        ...row.cells,
        owner: { kind: "text", text: index === 0 ? "team-edge" : "team-data" },
      },
    })),
  },
};
