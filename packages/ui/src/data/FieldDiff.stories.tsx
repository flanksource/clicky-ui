import type { Meta, StoryObj } from "@storybook/react-vite";
import { FieldDiff, FieldDiffValue, type FieldDiffRow } from "./FieldDiff";

const meta = {
  title: "Data/FieldDiff",
  component: FieldDiff,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "A field-by-field comparison: what a field was, what it becomes, and where it is written. Rows whose value changed are tinted (before as removed, after as added) and announced to screen readers; unchanged rows stay plain, so drift stands out in a long list. Equality is structural, and a row can override it with `changed`. Next to `CodeDiff`, which diffs text; use this for structured records.",
      },
    },
  },
  argTypes: {
    rows: { control: false },
    renderValue: { control: false },
  },
} satisfies Meta<typeof FieldDiff>;

export default meta;
type Story = StoryObj<typeof meta>;

const ACCOUNT_ROWS: FieldDiffRow[] = [
  { field: "Name", before: "Office supplies", after: "Office supplies", location: "accounts.name" },
  { field: "Tax type", before: "INPUT2", after: "NONE", location: "accounts.tax_type" },
  { field: "Description", before: "", after: "Stationery and consumables", location: "accounts.description" },
  { field: "Parent account", before: undefined, after: "6000", location: "accounts.parent_code" },
  { field: "Tracking", before: { region: "NZ" }, after: { region: "NZ" }, location: "accounts.tracking" },
];

export const AccountReclassification: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "A rule re-coding account 6100: the tax type and description change, the parent account is added where none was captured, and the name and tracking stay as they were.",
      },
    },
  },
  args: { rows: ACCOUNT_ROWS },
};

export const JournalReconciliation: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Applied locally versus the provider's journal. `renderValue` formats money; the difference column is the `location` slot, and a row can pin `changed: false` for amounts that differ only in precision.",
      },
    },
  },
  args: {
    columnLabels: { before: "Applied locally", after: "Provider", location: "Difference" },
    rows: [
      { field: "6100 Net", before: "1200.00", after: "1250.00", location: "+50.00" },
      { field: "6100 Tax", before: "180.00", after: "187.50", location: "+7.50" },
      { field: "2000 Gross", before: "1380.0", after: "1380.00", changed: false, location: "0.00" },
    ],
    renderValue: (value) => (
      <span className="font-mono tabular-nums">{typeof value === "string" ? Number(value).toLocaleString("en-NZ", { style: "currency", currency: "NZD" }) : <FieldDiffValue value={value} />}</span>
    ),
  },
};

export const Empty: Story = {
  args: { rows: [], emptyMessage: "No fields differ from the captured account" },
};
