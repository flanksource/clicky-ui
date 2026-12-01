import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fireEvent, userEvent, within } from "storybook/test";
import { DateTimePicker, type DateTimePickerProps } from "./DateTimePicker";

function DateTimePickerControlled({ value: initial, ...args }: DateTimePickerProps) {
  const [value, setValue] = useState(initial ?? "");
  return (
    <div className="max-w-xs space-y-3">
      <DateTimePicker {...args} value={value} onChange={setValue} />
      <div className="rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-xs">
        value={value || "empty"}
      </div>
    </div>
  );
}

const meta = {
  title: "Components/DateTimePicker",
  component: DateTimePicker,
  tags: ["autodocs"],
  render: (args) => <DateTimePickerControlled {...args} />,
  parameters: {
    docs: {
      description: {
        component:
          "Text input that accepts both absolute timestamps (`2026-06-16T09:30`) and relative expressions (`now-1h`), with a calendar button that opens an inline month calendar and time input (the same popover `dateMath` uses, without the shortcuts). Controlled by string. For a unified API prefer `DateField` with `mode=\"datetime\"`.",
      },
    },
  },
  argTypes: {
    value: { control: "text", description: "Absolute (YYYY-MM-DDTHH:mm) or relative (now-1h) string." },
    openButtonLabel: { control: "text" },
    disabled: { control: "boolean" },
    dateMath: { control: "boolean", description: "Opt in to a date/time inputs plus shortcuts popover behind the calendar button and invalid-expression feedback." },
    dateMathPresets: { control: "object", description: "Expressions offered in the date-math menu." },
    onChange: { control: false },
    prefix: { control: false },
    suffix: { control: false },
  },
  args: {
    "aria-label": "Selected date and time",
    value: "2026-06-16T09:30",
    openButtonLabel: "Open time picker",
    disabled: false,
  },
} satisfies Meta<typeof DateTimePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    const body = within(document.body);
    const input = canvas.getByLabelText("Selected date and time");
    await userEvent.click(canvas.getByRole("button", { name: "Open time picker" }));
    const time = body.getByLabelText("Time");
    await expect(body.queryByRole("group", { name: "Date math presets" })).not.toBeInTheDocument();
    await expect(body.getByRole("button", { name: "2026-06-16" })).toHaveAttribute("aria-pressed", "true");
    await expect(time).toHaveValue("09:30");
    await userEvent.click(body.getByRole("button", { name: "2026-06-02" }));
    await expect(input).toHaveValue("2026-06-02T09:30");
    fireEvent.change(time, { target: { value: "18:45" } });
    await expect(input).toHaveValue("2026-06-02T18:45");
    fireEvent.change(time, { target: { value: "" } });
    await expect(input).toHaveValue("2026-06-02");
  },
};

export const Relative: Story = { args: { value: "now-1h" } };

export const Disabled: Story = { args: { disabled: true } };

/** Opt-in `dateMath`: the calendar button opens date and time inputs on the left, date-math shortcuts on the right, and the resolved instant below. */
export const DateMath: Story = {
  args: { dateMath: true, value: "now-1h" },
  play: async ({ canvas }) => {
    const body = within(document.body);
    await userEvent.click(canvas.getByRole("button", { name: "Open time picker" }));
    await expect(body.getByTestId("date-math-resolved")).toBeVisible();
    await userEvent.click(body.getByRole("button", { name: "now-24h" }));
    await expect(canvas.getByLabelText("Selected date and time")).toHaveValue("now-24h");
    await expect(body.queryByRole("group", { name: "Date math presets" })).not.toBeInTheDocument();
  },
};

function DateTimePickerLockable(args: DateTimePickerProps) {
  const [locked, setLocked] = useState(false);
  return (
    <div className="max-w-xs space-y-3">
      <DateTimePickerControlled {...args} readOnly={locked} />
      <button type="button" onClick={() => setLocked((previous) => !previous)}>Toggle read-only</button>
    </div>
  );
}

export const ReadOnlyWhileOpen: Story = {
  args: { dateMath: true },
  render: (args) => <DateTimePickerLockable {...args} />,
  play: async ({ canvas }) => {
    const body = within(document.body);
    const trigger = canvas.getByRole("button", { name: "Open time picker" });
    const toggle = canvas.getByRole("button", { name: "Toggle read-only" });
    await userEvent.click(trigger);
    await expect(body.getByLabelText("Time")).toBeVisible();
    // A click without pointer events simulates a host update without dismissing the popover first.
    fireEvent.click(toggle);
    await expect(trigger).toBeDisabled();
    await expect(body.queryByRole("dialog", { name: "Open time picker" })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    await expect(trigger).toBeEnabled();
    await expect(body.queryByRole("dialog", { name: "Open time picker" })).not.toBeInTheDocument();
  },
};
