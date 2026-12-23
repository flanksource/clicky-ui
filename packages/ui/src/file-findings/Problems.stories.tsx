import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { Problems } from "./Problems";
import type { Problem } from "./problem-model";

const PROBLEMS: Problem[] = [
  {
    severity: "error",
    message: "Date of birth is in the future",
    source: "intake",
    rule: "dob",
    location: { kind: "jsonpath", jsonPath: "$.records[10].dateOfBirth", document: "members.json" },
  },
  {
    severity: "warning",
    message: "Unknown property `colour`",
    source: "schema",
    rule: "additionalProperties",
    location: { kind: "file", file: "config/products.yaml", line: 14, column: 3 },
  },
  {
    severity: "error",
    message: "Name is required",
    source: "intake",
    rule: "required",
    location: { kind: "jsonpath", jsonPath: "$.records[2].name", document: "members.json" },
  },
  { severity: "info", message: "Only the first 500 records were checked", source: "intake" },
];

/** What each problem is about: the offending source line or data value. */
const DETAILS: Record<string, string> = {
  dob: '"dateOfBirth": "2031-04-02"',
  required: '"name": ""',
  additionalProperties: "14 |   colour: blue",
};

const renderDetail = (problem: Problem) => {
  const detail = DETAILS[problem.rule ?? ""];
  return detail && <pre className="overflow-x-auto border-l border-border bg-muted/20 px-2 py-1 font-mono">{detail}</pre>;
};

const meta: Meta<typeof Problems> = {
  title: "Data/Lint/Problems",
  component: Problems,
  args: { problems: PROBLEMS, onOpen: fn(), onOpenDocument: fn() },
};
export default meta;
type Story = StoryObj<typeof Problems>;

export const Flat: Story = {};

export const Collapsible: Story = {
  args: { collapsible: true, groupByDocument: true, renderDetail },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const summary = canvas.getByRole("button", { name: /^Problems/ });
    await expect(canvasElement.querySelector("[data-problem-row]")).toBeNull();
    await userEvent.click(summary);
    await userEvent.click(canvas.getByRole("button", { name: /Date of birth/ }));
    await expect(canvas.getByText(DETAILS.dob!)).toBeVisible();
  },
};

export const CollapsibleExpanded: Story = { args: { collapsible: true, defaultOpen: true, title: "Lint", renderDetail } };

export const CollapsibleClean: Story = { args: { collapsible: true, problems: [] } };

export const GroupedByDocument: Story = {
  args: { groupByDocument: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Name is required/ }));
    await expect(canvasElement.querySelector("[data-problem-json-path]")).toHaveTextContent("$.records[2].name");
  },
};

export const Empty: Story = { args: { problems: [] } };
