import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { DurationRange, type DurationRangeProps } from "./DurationRange";

function Picker(args: DurationRangeProps) {
  const [value, setValue] = useState(args.value ?? "");
  return (
    <div className="max-w-xl space-y-4">
      <DurationRange {...args} value={value} onApply={setValue} />
      <div className="rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-xs">value={value || "empty"}</div>
    </div>
  );
}

const meta = {
  title: "Components/DurationRange",
  component: DurationRange,
  render: (args) => <Picker key={args.mode} {...args} />,
  args: { mode: "expr", label: "Duration", onApply: () => undefined },
  argTypes: {
    mode: {
      control: "inline-radio",
      options: ["fixed", "expr"],
      description: "`fixed` picks one duration; `expr` bounds one from either side.",
    },
    onApply: { control: false },
  },
  parameters: {
    docs: {
      description: {
        component: [
          "Duration picker with the layout of `TimeRange`: quick picks, then a typed value.",
          "",
          '- `mode="fixed"` picks one duration. The value is `5m`; `1m30s` is accepted and becomes `90s`.',
          '- `mode="expr"` bounds a duration. The value is `>=100ms`, `<5s` or `>=100ms,<5s`. A bound typed without an operator is inclusive.',
          "- A number typed without a unit is in `unit`.",
        ].join("\n"),
      },
    },
  },
} satisfies Meta<typeof DurationRange>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Expression: Story = { args: { value: ">=100ms,<5s" } };

export const Fixed: Story = {
  args: { mode: "fixed", label: "Capture for", value: "5m", presets: ["1m", "5m", "15m", "30m", "1h", "2h"] },
};

export const Empty: Story = { args: { emptyLabel: "Any duration" } };

export const WithSlider: Story = { args: { value: ">=200ms", domain: { min: 0, max: 1000, step: 10 } } };

export const Inline: Story = { args: { inline: true, value: "<=1s" }, decorators: [(Story) => <div className="w-80 rounded-md border border-border"><Story /></div>] };
