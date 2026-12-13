import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { UiBeaker, UiGraph, UiWarningCircle } from "../icons";
import { RouterProvider } from "../rpc/RouterProvider";
import { useMemoryRouter } from "../rpc/router";
import { TabPanel, Tabs } from "./Tabs";

const meta: Meta<typeof Tabs> = {
  title: "Layout/Tabs",
  component: Tabs,
  parameters: {
    docs: {
      description: {
        component:
          "Controlled tab strip built on TabButton. Defaults to the `underline` variant (the row carries a bottom border and the active tab's underline overlaps it). Render the matching panel yourself from `value`.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof Tabs>;

const items = [
  { id: "overview", label: "Overview" },
  { id: "checks", label: "Checks", icon: UiBeaker, count: 6 },
  { id: "bench", label: "Bench", icon: UiGraph },
  { id: "issues", label: "Issues", icon: UiWarningCircle, count: 2, countColor: "bg-rose-500" },
];

export const Underline: Story = {
  render: () => {
    const [value, setValue] = useState("overview");
    return (
      <div className="w-[480px]">
        <Tabs tabs={items} value={value} onChange={setValue} />
        <div className="p-density-3 text-sm text-muted-foreground">Active: {value}</div>
      </div>
    );
  },
};

export const Pill: Story = {
  render: () => {
    const [value, setValue] = useState("overview");
    return (
      <div className="w-[480px]">
        <Tabs tabs={items} value={value} onChange={setValue} variant="pill" />
        <div className="p-density-3 text-sm text-muted-foreground">Active: {value}</div>
      </div>
    );
  },
};

const manyTabs = [
  "Overview",
  "Contacts",
  "Contracts",
  "Invoices",
  "Payments",
  "Documents",
  "Activity",
  "Notes",
  "Settings",
].map((label) => ({ id: label.toLowerCase(), label }));

export const OverflowScrolls: Story = {
  tags: ["browser"],
  parameters: {
    docs: { description: { story: "Nine tabs in a narrow column scroll horizontally; the selected tab is scrolled into view." } },
  },
  render: () => {
    const [value, setValue] = useState("overview");
    return (
      <div className="w-[360px]">
        <Tabs tabs={manyTabs} value={value} onChange={setValue} aria-label="Company sections" />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const tablist = within(canvasElement).getByRole("tablist", { name: "Company sections" });
    await expect(tablist.scrollWidth).toBeGreaterThan(tablist.clientWidth);
  },
};

export const KeyboardNavigation: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "A roving tabindex: Tab enters the strip on the selected tab, ArrowLeft/ArrowRight (wrapping), Home and End move focus and selection, and disabled tabs are skipped. `TabPanel` pairs each tab with a `role=tabpanel` through `idPrefix`.",
      },
    },
  },
  render: () => {
    const [value, setValue] = useState("overview");
    const tabs = [...items.slice(0, 2), { id: "locked", label: "Locked", disabled: true }, { id: "bench", label: "Bench" }];
    return (
      <div className="w-[480px]">
        <Tabs tabs={tabs} value={value} onChange={setValue} idPrefix="kbd" aria-label="Sections" />
        {tabs.map((tab) => (
          <TabPanel key={tab.id} idPrefix="kbd" id={tab.id} active={tab.id === value} className="p-density-3 text-sm">
            Panel for {tab.id}
          </TabPanel>
        ))}
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    canvas.getByRole("tab", { name: /Overview/ }).focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    await expect(canvas.getByRole("tab", { name: /Bench/ })).toHaveAttribute("aria-selected", "true");
    await expect(canvas.getByRole("tabpanel")).toHaveTextContent("Panel for bench");
    await userEvent.keyboard("{Home}");
    await expect(canvas.getByRole("tab", { name: /Overview/ })).toHaveFocus();
  },
};

export const BoundToUrl: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "`urlParam=\"tab\"` keeps the selected tab in the query string through the RouterAdapter (here an in-memory one). The first tab is the default and is left out of the URL.",
      },
    },
  },
  render: () => {
    const router = useMemoryRouter("/company/42");
    return (
      <RouterProvider adapter={router}>
        <div className="w-[480px]">
          <Tabs tabs={items} urlParam="tab" aria-label="Sections" />
          <div className="p-density-3 font-mono text-xs text-muted-foreground">
            {router.pathname}
            {router.search}
          </div>
        </div>
      </RouterProvider>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("tab", { name: /Bench/ }));
    await expect(canvas.getByText("/company/42?tab=bench")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("tab", { name: /Overview/ }));
    await expect(canvas.getByText("/company/42")).toBeInTheDocument();
  },
};

export const WithDisabled: Story = {
  render: () => {
    const [value, setValue] = useState("overview");
    return (
      <div className="w-[480px]">
        <Tabs
          tabs={[...items.slice(0, 2), { id: "locked", label: "Locked", disabled: true }]}
          value={value}
          onChange={setValue}
        />
      </div>
    );
  },
};
