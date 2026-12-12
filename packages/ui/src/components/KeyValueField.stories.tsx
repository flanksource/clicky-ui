import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { KeyValueField, type KeyValueEntry, type KeyValueFieldProps } from "./KeyValueField";

const meta = {
  title: "Components/KeyValueField",
  component: KeyValueField,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "Editable key/value rows. Every row has a stable id, so renaming a key edits the same input in place and keeps focus; duplicate and missing keys are flagged inline and withheld from `onChange`, so the host never receives a value that lost data. `output=\"entries\"` emits ordered `{ key, value }` rows instead of a record. `onValidityChange` lets the host disable Save while rows are invalid.",
      },
    },
  },
  argTypes: {
    value: { control: false },
    onChange: { control: false },
    renderValue: { control: false },
  },
} satisfies Meta<typeof KeyValueField>;

export default meta;
type Story = StoryObj<typeof meta>;

function Controlled({
  initial,
  output,
  renderValue,
}: {
  initial: Record<string, string>;
  output?: "record" | "entries";
  renderValue?: KeyValueFieldProps["renderValue"];
}) {
  const [value, setValue] = useState<Record<string, string> | readonly KeyValueEntry[]>(initial);
  const [valid, setValid] = useState(true);
  return (
    <div className="max-w-xl space-y-3">
      <KeyValueField
        value={value}
        onChange={setValue}
        onValidityChange={setValid}
        {...(output ? { output } : {})}
        {...(renderValue ? { renderValue } : {})}
      />
      <pre className="rounded-md bg-muted p-density-3 text-xs">{JSON.stringify(value, null, 2)}</pre>
      <p className="text-xs text-muted-foreground">{valid ? "Valid" : "Invalid: fix the highlighted keys to emit again"}</p>
    </div>
  );
}

export const Basic: Story = {
  args: { value: {}, onChange: () => undefined },
  render: () => <Controlled initial={{ region: "nz-north", tier: "gold" }} />,
};

export const CustomValueControl: Story = {
  parameters: {
    docs: { description: { story: "`renderValue` replaces the text input for the value, here with a select." } },
  },
  args: { value: {}, onChange: () => undefined },
  render: () => (
    <Controlled
      initial={{ tax: "GST", rounding: "nearest" }}
      renderValue={({ value, onChange, id, readOnly, "aria-label": label }) => (
        <select
          id={id}
          aria-label={label}
          disabled={readOnly}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-control-h w-full rounded-md border border-input bg-background px-density-2 text-sm"
        >
          {["GST", "VAT", "nearest", "up", "down"].map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      )}
    />
  ),
};

export const DuplicateKey: Story = {
  parameters: {
    docs: { description: { story: "Rename `tier` to `region`: both rows show \"Duplicate key\" and nothing is emitted until one is changed." } },
  },
  args: { value: {}, onChange: () => undefined },
  render: () => <Controlled initial={{ region: "nz-north", tier: "gold" }} />,
};

export const OrderedEntries: Story = {
  args: { value: {}, onChange: () => undefined },
  render: () => <Controlled initial={{ "journal.reference": "INV-1001", "journal.narration": "Office supplies" }} output="entries" />,
};

export const ReadOnly: Story = {
  args: { value: { region: "nz-north", tier: "gold" }, onChange: () => undefined, readOnly: true },
};

export const Empty: Story = {
  args: { value: {}, onChange: () => undefined, emptyMessage: "No parameters yet", addLabel: "Add parameter" },
};
