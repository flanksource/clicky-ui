import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, userEvent, within } from "storybook/test";
import type { ChatContextItem } from "../data/ai/context";
import { OperationEntityContextPicker } from "./OperationEntityContextPicker";
import type { EntityContextExtraSource } from "./OperationEntityContextPicker.model";
import { schemesClient } from "./operationEntityPicker.fixtures";

const pullRequests: EntityContextExtraSource = {
  key: "prs",
  label: "Pull requests",
  load: async (query) =>
    [
      { id: "pr:acme/api#7", type: "pull-request", label: "Fix retries", fields: { repo: "acme/api" } },
      { id: "pr:acme/web#12", type: "pull-request", label: "Add context palette", fields: { repo: "acme/web" } },
    ].filter((item) => item.label.toLowerCase().includes(query.toLowerCase())),
};

function ContextPickerDemo({ withExtraSource }: { withExtraSource: boolean }) {
  const client = useMemo(() => schemesClient(), []);
  const queryClient = useMemo(() => new QueryClient(), []);
  const [items, setItems] = useState<ChatContextItem[]>([]);
  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex max-w-xl flex-col gap-2">
        <OperationEntityContextPicker
          client={client}
          items={items}
          onAdd={(item) => setItems((current) => [...current, item])}
          onAddMany={(added) => setItems((current) => [...current, ...added])}
          {...(withExtraSource ? { extraSources: [pullRequests] } : {})}
        />
        <ul aria-label="Attached context" className="text-sm">
          {items.map((item) => (
            <li key={item.id}>{item.label}</li>
          ))}
        </ul>
      </div>
    </QueryClientProvider>
  );
}

const meta = {
  title: "Clicky-RPC/OperationEntityContextPicker",
  component: ContextPickerDemo,
  parameters: { layout: "padded" },
  args: { withExtraSource: false },
} satisfies Meta<typeof ContextPickerDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SearchAndAttach: Story = {
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const body = within(document.body);
    await step("open the palette and attach a scheme", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "Add context" }));
      await userEvent.click(await body.findByRole("option", { name: /G0000012/ }));
      await expect(await canvas.findByText("G0000012")).toBeInTheDocument();
    });
    await step("the attached scheme is disabled in the palette", async () => {
      await expect(body.getByRole("option", { name: /G0000012/ })).toHaveAttribute("aria-disabled", "true");
    });
  },
};

export const WithPullRequests: Story = {
  args: { withExtraSource: true },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const body = within(document.body);
    await step("scope to pull requests and attach one", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "Add context" }));
      await userEvent.click(await body.findByRole("button", { name: "Pull requests" }));
      await userEvent.click(await body.findByRole("option", { name: /Fix retries/ }));
      await expect(await canvas.findByText("Fix retries")).toBeInTheDocument();
    });
  },
};
