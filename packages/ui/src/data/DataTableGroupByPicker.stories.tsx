import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { DataTableGroupByPicker } from "./DataTableGroupingControls";

const OPTIONS = [
  { value: "status", label: "Status" },
  { value: "ledger", label: "Ledger" },
  { value: "year", label: "Year" },
  { value: "workflow", label: "Workflow" },
];

function Demo({ initial, minLevels, maxLevels }: { initial: string[]; minLevels?: number; maxLevels?: number }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="flex flex-col gap-2">
      <DataTableGroupByPicker
        options={OPTIONS}
        value={value}
        onChange={setValue}
        {...(minLevels !== undefined ? { minLevels } : {})}
        {...(maxLevels !== undefined ? { maxLevels } : {})}
      />
      <output data-testid="value" className="text-xs text-muted-foreground">{value.join(" > ")}</output>
    </div>
  );
}

const meta = {
  title: "Data/DataTableGroupByPicker",
  component: DataTableGroupByPicker,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "An ordered multi-level group-by picker. The host owns the `string[]` (outermost level first). Each level has up/down/remove buttons named after its field, and the add control offers only the fields not yet used.",
      },
    },
  },
  args: { options: OPTIONS, value: [], onChange: () => {} },
} satisfies Meta<typeof DataTableGroupByPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ChooseReorderRemove: Story = {
  render: () => <Demo initial={["status"]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const value = () => canvas.getByTestId("value");
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: "Add group level" }), "ledger");
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: "Add group level" }), "year");
    await expect(value()).toHaveTextContent("status > ledger > year");
    await userEvent.click(canvas.getByRole("button", { name: "Move Year up" }));
    await expect(value()).toHaveTextContent("status > year > ledger");
    await userEvent.click(canvas.getByRole("button", { name: "Move Status down" }));
    await expect(value()).toHaveTextContent("year > status > ledger");
    await userEvent.click(canvas.getByRole("button", { name: "Remove Status from grouping" }));
    await expect(value()).toHaveTextContent("year > ledger");
  },
};

export const Keyboard: Story = {
  render: () => <Demo initial={["status", "ledger"]} />,
  parameters: { docs: { description: { story: "Every control is a real button: Tab to a level's button and press Enter or Space." } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    canvas.getByRole("button", { name: "Move Status down" }).focus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByTestId("value")).toHaveTextContent("ledger > status");
  },
};

export const MinAndMaxLevels: Story = {
  render: () => <Demo initial={["status"]} minLevels={1} maxLevels={2} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Remove Status from grouping" })).toBeDisabled();
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: "Add group level" }), "year");
    await expect(canvas.queryByRole("combobox", { name: "Add group level" })).toBeNull();
  },
};
