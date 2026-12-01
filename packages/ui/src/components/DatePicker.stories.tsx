import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fireEvent, userEvent, within } from "storybook/test";
import { DatePicker, type DatePickerProps } from "./DatePicker";

function DatePickerControlled({ value: initial, ...args }: DatePickerProps) {
  const [value, setValue] = useState(initial ?? "");
  return (
    <div className="max-w-xs space-y-3">
      <DatePicker {...args} value={value} onChange={setValue} />
      <div className="rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-xs">
        value={value || "empty"}
      </div>
    </div>
  );
}

const meta = {
  title: "Components/DatePicker",
  component: DatePicker,
  tags: ["autodocs"],
  render: (args) => <DatePickerControlled {...args} />,
  parameters: {
    docs: {
      description: {
        component:
          "Native `<input type=\"date\">` with a hidden default indicator and a calendar button that opens an inline month calendar (the same one `dateMath` uses, without the shortcuts). Controlled via an ISO `YYYY-MM-DD` string. For a unified date/datetime API prefer `DateField`.",
      },
    },
  },
  argTypes: {
    value: { control: "text", description: "Controlled ISO date string (YYYY-MM-DD)." },
    openButtonLabel: { control: "text", description: "Accessible label for the calendar button." },
    disabled: { control: "boolean" },
    dateMath: { control: "boolean", description: "Opt in to relative expressions (`now-7d`, `now/M`) and a date input plus shortcuts popover behind the calendar button." },
    dateMathPresets: { control: "object", description: "Expressions offered in the date-math menu." },
    onChange: { control: false },
  },
  args: {
    "aria-label": "Selected date",
    value: "2026-06-16",
    openButtonLabel: "Open date picker",
    disabled: false,
  },
} satisfies Meta<typeof DatePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    const body = within(document.body);
    await userEvent.click(canvas.getByRole("button", { name: "Open date picker" }));
    await expect(body.getByRole("button", { name: "2026-06-16" })).toHaveAttribute("aria-pressed", "true");
    await expect(body.queryByRole("group", { name: "Date math presets" })).not.toBeInTheDocument();
    await expect(body.queryByLabelText("Time")).not.toBeInTheDocument();
    await userEvent.click(body.getByRole("button", { name: "Next month" }));
    await expect(body.getByText("July 2026")).toBeVisible();
    await userEvent.click(body.getByRole("button", { name: "2026-07-15" }));
    await expect(canvas.getByLabelText("Selected date")).toHaveValue("2026-07-15");
    await expect(body.queryByRole("dialog", { name: "Open date picker" })).not.toBeInTheDocument();
  },
};

export const Empty: Story = { args: { value: "" } };

export const Disabled: Story = { args: { disabled: true } };

/** Opt-in `dateMath`: type `now-7d` or `now/M`, or open the calendar button: a date input on the left, date-math shortcuts on the right, and the resolved instant below. */
export const DateMath: Story = {
  args: { dateMath: true, value: "now-7d" },
  play: async ({ canvas }) => {
    const body = within(document.body);
    const input = canvas.getByLabelText("Selected date");
    await userEvent.click(canvas.getByRole("button", { name: "Open date picker" }));
    const menu = within(body.getByRole("dialog", { name: "Open date picker" }));
    await expect(menu.queryByRole("button", { pressed: true, name: /^\d{4}-/ })).not.toBeInTheDocument();
    await expect(menu.getByTestId("date-math-resolved")).toHaveTextContent(/^= \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    await userEvent.click(menu.getByRole("button", { name: "now-30d" }));
    await expect(input).toHaveValue("now-30d");
    await expect(body.queryByRole("group", { name: "Date math presets" })).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: "now+999999999d" } });
    await userEvent.click(canvas.getByRole("button", { name: "Open date picker" }));
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(body.getByText(/Not a date or date-math expression/)).toBeVisible();
  },
};

export const CustomPresets: Story = {
  args: { dateMath: true, dateMathPresets: ["now-3d"] },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open date picker" }));
    const presets = within(within(document.body).getByRole("group", { name: "Date math presets" }));
    await expect(presets.getAllByRole("button").map((button) => button.textContent)).toEqual(["now-3d"]);
  },
};

export const Bounded: Story = {
  args: { value: "2026-04-21", min: "2026-04-10", max: "2026-04-30" },
  play: async ({ canvas }) => {
    const body = within(document.body);
    const trigger = canvas.getByRole("button", { name: "Open date picker" });
    const input = canvas.getByLabelText("Selected date");
    await userEvent.click(trigger);
    const beforeMin = body.getByRole("button", { name: "2026-04-09" });
    const afterMax = body.getByRole("button", { name: "2026-05-01" });
    await expect(beforeMin).toBeDisabled();
    await expect(afterMax).toBeDisabled();
    await userEvent.click(beforeMin);
    await userEvent.click(afterMax);
    await expect(input).toHaveValue("2026-04-21");
    await userEvent.click(body.getByRole("button", { name: "2026-04-10" }));
    await expect(input).toHaveValue("2026-04-10");
    await userEvent.click(trigger);
    await userEvent.click(body.getByRole("button", { name: "2026-04-30" }));
    await expect(input).toHaveValue("2026-04-30");
  },
};
