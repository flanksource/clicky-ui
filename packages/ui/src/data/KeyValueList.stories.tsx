import type { Meta, StoryObj } from "@storybook/react-vite";
import { KeyValueList } from "./KeyValueList";

const meta = {
  title: "Data/KeyValueList",
  component: KeyValueList,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "A bordered, divided `<dl>` of label/value rows for compact detail panels. Items marked `hidden` are filtered out; an empty list renders `emptyMessage`. For richer rows with actions use `Properties`.",
      },
    },
  },
  argTypes: {
    items: { control: false },
    emptyMessage: { control: "text" },
  },
  args: {
    items: [
      { key: "name", label: "Name", value: "payments-api" },
      { key: "namespace", label: "Namespace", value: "prod" },
      { key: "image", label: "Image", value: <code className="font-mono text-xs">ghcr.io/acme/payments:1.4.2</code> },
      { key: "replicas", label: "Replicas", value: "3 / 3" },
      { key: "internal", label: "Internal", value: "secret", hidden: true },
    ],
  },
} satisfies Meta<typeof KeyValueList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="max-w-md">
      <KeyValueList {...args} />
    </div>
  ),
};

export const GridHidingEmptyValues: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "`layout=\"grid\"` puts the pairs in two columns with each label above its value, and `hideEmpty` drops items whose value is null, undefined, an empty string or an em dash, so a sparse record collapses instead of showing a wall of dashes.",
      },
    },
  },
  args: {
    layout: "grid",
    hideEmpty: true,
    items: [
      { key: "name", label: "Name", value: "Acme Holdings Ltd" },
      { key: "tax", label: "Tax number", value: "—" },
      { key: "currency", label: "Currency", value: "NZD" },
      { key: "phone", label: "Phone", value: "" },
      { key: "web", label: "Website", value: "https://acme.example" },
      { key: "open", label: "Open invoices", value: 0 },
    ],
  },
  render: (args) => (
    <div className="max-w-2xl">
      <KeyValueList {...args} />
    </div>
  ),
};

export const Empty: Story = {
  args: { items: [], emptyMessage: "No metadata available" },
};
