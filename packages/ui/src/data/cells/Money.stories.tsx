import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { Money, type MoneyFormatter } from "./Money";

// The formatter is the app's: Money only decides the sign convention, the
// colour and the alignment-friendly typography.
const formatMoney: MoneyFormatter = (magnitude, currency) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency ?? "USD",
  }).format(magnitude);

const meta = {
  title: "Data/Cells/Money",
  component: Money,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "A money amount for tables and standalone use: `tabular-nums`, never wrapped, negatives in the `negative` colour token. `format` is app-supplied and receives the magnitude, so the `sign` convention (`minus`, `parentheses`, `drcr`) is applied here and never fights the formatter. `null` / `undefined` show an explicit placeholder; a non-numeric value throws. In a DataTable use `kind: \"amount\"`.",
      },
    },
  },
  argTypes: {
    sign: { control: "inline-radio", options: ["minus", "parentheses", "drcr"] },
    value: { control: "number" },
  },
  args: { value: -1234.5, currency: "USD", format: formatMoney, sign: "minus" },
} satisfies Meta<typeof Money>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId("money")).toHaveTextContent(
      "-$1,234.50",
    );
  },
};

export const SignConventions: Story = {
  render: (args) => (
    <table className="text-sm">
      <tbody>
        {(["minus", "parentheses", "drcr"] as const).map((sign) => (
          <tr key={sign}>
            <td className="pr-4 font-mono text-xs text-muted-foreground">{sign}</td>
            <td className="pr-4 text-right">
              <Money {...args} sign={sign} value={-1234.5} />
            </td>
            <td className="text-right">
              <Money {...args} sign={sign} value={98765.43} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  ),
};

export const Placeholder: Story = {
  args: { value: null, placeholder: "n/a" },
};
