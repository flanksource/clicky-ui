import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { ThemeProvider } from "../hooks/theme-provider";
import { useTheme } from "../hooks/use-theme";
import { Button } from "../components/button";
import { DataTable, type DataTableColumn } from "./DataTable";
import type { MoneyFormatter } from "./cells/Money";
import { SelectionActionBar } from "./SelectionActionBar";

type Line = {
  id: string;
  account: string;
  currency: string;
  debit: number | null;
  credit: number | null;
  balance: number | string | null;
};

const lines: Line[] = [
  { id: "l1", account: "Cash at bank", currency: "USD", debit: 12500, credit: null, balance: 12500 },
  { id: "l2", account: "Accounts payable", currency: "USD", debit: null, credit: 4300.5, balance: -4300.5 },
  { id: "l3", account: "Prepaid expenses", currency: "USD", debit: 800, credit: null, balance: "800.00" },
  { id: "l4", account: "Unreconciled", currency: "USD", debit: null, credit: null, balance: null },
];

const formatMoney: MoneyFormatter = (magnitude, currency) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency ?? "USD",
  }).format(magnitude);

const amountColumn = (
  key: "debit" | "credit" | "balance",
  label: string,
  sign: "minus" | "parentheses" | "drcr" = "minus",
): DataTableColumn<Line> => ({
  key,
  label,
  kind: "amount",
  sortable: true,
  amount: { format: formatMoney, sign, currency: (row) => row.currency },
});

const sumOf = (rows: Line[], key: "debit" | "credit") =>
  rows.reduce((total, row) => total + (row[key] ?? 0), 0);

const meta = {
  title: "Data/DataTable Accounting",
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component:
          "Accounting primitives for DataTable: `kind: \"amount\"` columns, a column-aligned `summaryRow`, `selectionBar={false}` with one shared `SelectionActionBar`, and a theme that follows `<ThemeProvider>`.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const AmountColumns: Story = {
  render: () => (
    <DataTable<Line>
      data={lines}
      columns={[
        { key: "account", label: "Account", grow: true },
        amountColumn("debit", "Debit"),
        amountColumn("credit", "Credit"),
        amountColumn("balance", "Balance", "parentheses"),
      ]}
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          "Right-aligned, tabular-nums, never wrapped; negatives use the `negative` token and the column's sign convention; `null` shows the placeholder.",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("($4,300.50)")).toBeVisible();
    const prepaid = within(canvas.getByText("Prepaid expenses").closest("tr")!);
    await expect(prepaid.getAllByText("$800.00")).toHaveLength(2);
  },
};

export const SummaryRow: Story = {
  render: () => (
    <DataTable<Line>
      data={lines}
      columns={[
        { key: "account", label: "Account", grow: true },
        amountColumn("debit", "Debit"),
        amountColumn("credit", "Credit"),
      ]}
      footer="4 journal lines"
      summaryRow={{
        label: "Total",
        cells: {
          debit: ({ rows }) => formatMoney(sumOf(rows, "debit"), "USD"),
          credit: ({ rows }) => formatMoney(sumOf(rows, "credit"), "USD"),
        },
      }}
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          "`summaryRow` renders cells under their columns, unlike the free-form `footer` strip beneath the table. Cell functions receive the filtered rows.",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const summary = within(within(canvasElement).getByTestId("data-table-summary-row"));
    await expect(summary.getByText("Total")).toBeVisible();
    await expect(summary.getByText("$13,300.00")).toBeVisible();
    await expect(summary.getByText("$4,300.50")).toBeVisible();
  },
};

const GROUPS: Record<string, Line[]> = {
  Pending: lines.slice(0, 2),
  Approved: lines.slice(2),
};

function SharedSelectionBarShowcase() {
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const ids = Object.values(selected).flat();
  const [approved, setApproved] = useState<string[]>([]);
  return (
    <div className="flex flex-col gap-density-4">
      <div className="flex min-h-9 items-center">
        {ids.length > 0 ? (
          <SelectionActionBar<Line>
            actions={[
              {
                id: "approve",
                label: "Approve",
                primary: true,
                onSelect: (context) => setApproved(context.selectedRowIds),
              },
            ]}
            context={{
              selectedRowIds: ids,
              selectedRows: [],
              clearSelection: () => setSelected({}),
            }}
          />
        ) : (
          <span className="text-sm text-muted-foreground">Nothing selected</span>
        )}
      </div>
      {Object.entries(GROUPS).map(([group, rows]) => (
        <section key={group} aria-label={group} className="flex flex-col gap-density-1">
          <h3 className="text-sm font-medium">{group}</h3>
          <DataTable<Line>
            data={rows}
            columns={[
              { key: "account", label: "Account", grow: true },
              amountColumn("balance", "Balance"),
            ]}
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
      <p className="text-sm text-muted-foreground">
        {approved.length ? `Approved ${approved.join(", ")}` : "No approvals yet."}
      </p>
    </div>
  );
}

export const SharedSelectionBar: Story = {
  render: () => <SharedSelectionBarShowcase />,
  parameters: {
    docs: {
      description: {
        story:
          "`selectionBar={false}` stops each table from rendering its own bulk bar, so the host mounts one `SelectionActionBar` over the combined selection of several tables.",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select row l1" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select row l3" }));
    await expect(canvas.getAllByTestId("data-table-selection-count")).toHaveLength(1);
    await expect(canvas.getByText("2 selected")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Approve" }));
    await expect(canvas.getByText("Approved l1, l3")).toBeVisible();
  },
};

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      Toggle theme ({resolvedTheme})
    </Button>
  );
}

export const ThemeFollowsProvider: Story = {
  render: () => (
    <ThemeProvider defaultTheme="light">
      <div className="flex flex-col gap-density-3">
        <ThemeToggle />
        <DataTable<Line>
          data={lines}
          columns={[
            { key: "account", label: "Account", grow: true },
            amountColumn("balance", "Balance"),
          ]}
        />
      </div>
    </ThemeProvider>
  ),
  parameters: {
    docs: {
      description: {
        story:
          "With no `theme` prop the table follows the enclosing ThemeProvider, so toggling the app theme re-themes it.",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const root = () => canvas.getByRole("table").closest("[data-theme]");
    await expect(root()).toHaveAttribute("data-theme", "light");
    await userEvent.click(canvas.getByRole("button", { name: /Toggle theme/ }));
    await expect(root()).toHaveAttribute("data-theme", "dark");
  },
};
