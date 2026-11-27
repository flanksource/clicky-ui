import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { InlineError } from "./InlineError";

const httpError = Object.assign(new Error("request failed: 500 Internal Server Error"), {
  method: "POST",
  url: "/api/v1/widgets",
  status: 500,
  responseBody: '{"error":"database connection refused","trace":"a1b2c3"}',
});

const meta = {
  title: "Clicky-RPC/InlineError",
  component: InlineError,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "Inline error card for a failed operation: a title + message, and an expandable 'More details' section that surfaces the request method/url/status and response body when the error object carries them (as the rpc api client's errors do).",
      },
    },
  },
  argTypes: { error: { control: false } },
  args: { title: "Failed to load widgets", error: httpError },
} satisfies Meta<typeof InlineError>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithRequestDetails: Story = {
  render: (args) => (
    <div className="max-w-lg">
      <InlineError {...args} />
    </div>
  ),
};

export const MessageOnly: Story = {
  args: { title: "Something went wrong", error: new Error("network timeout after 30s") },
  render: (args) => (
    <div className="max-w-lg">
      <InlineError {...args} />
    </div>
  ),
};

export const WithRetry: Story = {
  args: { title: "Failed to load widgets", error: httpError, onRetry: () => {} },
  render: (args) => (
    <div className="max-w-lg">
      <InlineError {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    // The title and message are the alert; Retry sits beside it, so its label changing is not announced again.
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("Failed to load widgets");
    await expect(canvas.getByRole("alert")).not.toContainElement(canvas.getByRole("button", { name: "Retry" }));
  },
};

export const Retrying: Story = {
  args: { title: "Failed to load widgets", error: httpError, onRetry: () => {}, retrying: true },
  render: (args) => (
    <div className="max-w-lg">
      <InlineError {...args} />
    </div>
  ),
};

export const WithRecoveryAction: Story = {
  args: {
    title: "Could not preview this clone",
    error: new Error("The target is missing required stored procedures."),
    runNow: { onClick: () => {} },
  },
  render: (args) => (
    <div className="max-w-lg">
      <InlineError {...args} />
    </div>
  ),
};
