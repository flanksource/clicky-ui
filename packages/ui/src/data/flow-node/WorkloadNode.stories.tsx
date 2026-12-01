import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { UiEndpoint, UiGlobe, UiQueue } from "../../icons";
import { WorkloadNode, type WorkloadNodeWorkload } from "./WorkloadNode";

const ICON_CLASS = "h-5 w-5 shrink-0";
const SERVICE = "#0D9488";

const API: WorkloadNodeWorkload = {
  id: "orders-api",
  name: "orders-api",
  subtitle: "…/v1/orders",
  color: SERVICE,
  icon: <UiEndpoint className={ICON_CLASS} style={{ color: SERVICE }} />,
  metrics: { red: { requests: 42, errorRate: 1.9, errorBreach: true, duration: { avg: 210, p95: 640, max: 1900 }, direction: "consume", label: "consume" } },
  children: [
    {
      id: "orders-callback",
      name: "/orders/callback",
      icon: <UiGlobe className={ICON_CLASS} style={{ color: "#2563eb" }} />,
      metrics: { red: { requests: 41, errorRate: 0.2, duration: { avg: 45, p95: 120, max: 380 } } },
    },
  ],
};

const meta = {
  title: "Data/Flow/WorkloadNode",
  component: WorkloadNode,
  args: { workload: API },
  decorators: [(Story) => <div className="w-60"><Story /></div>],
} satisfies Meta<typeof WorkloadNode>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A workload with one part joined underneath; each box carries its own RED metrics. */
export const WithChild: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTitle("consume rate")).toHaveTextContent("42/min");
    await expect(canvas.getByText("/orders/callback")).toBeInTheDocument();
  },
};

export const Standalone: Story = {
  args: { workload: { ...API, children: [] } },
};

export const Queue: Story = {
  args: {
    workload: {
      name: "CreateScheme.Out",
      color: "#714099",
      icon: <UiQueue className={ICON_CLASS} style={{ color: "#714099" }} />,
      metrics: { queue: { size: 18, enqueued: 42, dequeued: 42, dlq: 2 } },
    },
  },
};

/** Several parts: middle parts join both ways, so every divider is a single dashed line. */
export const ManyChildren: Story = {
  args: {
    workload: {
      ...API,
      children: [
        ...(API.children ?? []),
        { name: "/actuator/health", icon: <UiGlobe className={ICON_CLASS} style={{ color: "#2563eb" }} /> },
      ],
    },
  },
};

/** `hangChildren` keeps the node's layout box to the workload alone, so neighbours centre on it. */
export const HangingChildren: Story = {
  args: { hangChildren: true },
  decorators: [(Story) => <div className="flex h-56 items-start"><Story /></div>],
};
