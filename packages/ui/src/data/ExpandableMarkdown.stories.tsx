import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { ExpandableMarkdown } from "./ExpandableMarkdown";

const RESULT = [
  "**Result:** the five reported react-doctor violations are fixed. I also fixed hits in other PR-changed files that were likely failing the PR `lint` check.",
  "",
  "**Original five:**",
  "",
  "- `DatePicker.tsx:26` and `DateTimePicker.tsx:26`: thin wrappers over a shared `date-input-field.tsx`.",
  "- `ErrorDetails.tsx:42`: split into smaller components.",
  "- `TestDetailPanel.tsx:252`: split into `SelectedTestDetail` and helper hooks.",
  "",
  "**Still flagged:**",
  "",
  "- `use-prompts.ts:162` still reports `no-fetch-in-effect`.",
  "- `VerificationResults.tsx:69` has a complexity hit; the file is not in the PR diff.",
].join("\n");

const meta: Meta<typeof ExpandableMarkdown> = {
  title: "Data/ExpandableMarkdown",
  component: ExpandableMarkdown,
  args: {
    text: RESULT,
    className: "text-xs text-amber-700 dark:text-amber-400",
    expandLabel: "Show full result",
    collapseLabel: "Collapse result",
  },
  decorators: [(Story) => <div style={{ maxWidth: 390 }}><Story /></div>],
  parameters: {
    docs: {
      description: {
        component:
          "A long markdown message held to one truncated line until the chevron is pressed. Expanded, it renders as markdown inside a bounded, scrollable area and keeps the tone class it was given.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ExpandableMarkdown>;

export const Collapsed: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Show full result" })).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.queryAllByRole("listitem")).toHaveLength(0);
  },
};

export const Expanded: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Show full result" }));
    await expect((await canvas.findAllByRole("listitem")).length).toBe(5);
  },
};
