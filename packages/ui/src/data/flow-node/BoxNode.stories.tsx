import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { UiEndpoint, UiQueue } from "../../icons";
import { BoxNode } from "./BoxNode";
import { QueueStats, RedLine } from "./FlowMetrics";

const ICON_CLASS = "h-5 w-5 shrink-0";

const meta = {
  title: "Data/Flow/BoxNode",
  component: BoxNode,
  args: {
    title: "ORDERS.REQUEST",
    subtitle: "queue",
    className: "border-l-orange-600",
    icon: <UiQueue className={`${ICON_CLASS} text-orange-600`} />,
  },
  decorators: [(Story) => <div className="w-56"><Story /></div>],
} satisfies Meta<typeof BoxNode>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TitleOnly: Story = {};

export const WithQueueMetrics: Story = {
  args: { children: <QueueStats counts={{ size: 740, enqueued: 412, dequeued: 409, dlq: 3, per: "/s" }} /> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTitle("dead letter 3")).toBeInTheDocument();
  },
};

export const WithRedMetrics: Story = {
  args: {
    title: "Pricing service",
    subtitle: "…/v1/price",
    className: "border-l-teal-600",
    icon: <UiEndpoint className={`${ICON_CLASS} text-teal-600`} />,
    children: <RedLine metrics={{ requests: 412, per: "/s", errorRate: 2.1, errorBreach: true, duration: { avg: 9, p95: 24, max: 85 } }} />,
  },
};

export const Dashed: Story = {
  args: { title: "ORDERS.DLQ", subtitle: "dead letter", dashed: true, children: <QueueStats counts={{ size: 3, enqueued: 1 }} /> },
};

/** Two boxes stacked with `join`: the stripe runs unbroken and one dashed divider replaces the meeting borders. */
export const Joined: Story = {
  render: (args) => (
    <div className="flex flex-col">
      <BoxNode {...args} join="bottom" />
      <BoxNode title="ORDERS.REPLY" subtitle="reply queue" className={args.className} icon={args.icon} join="top">
        <QueueStats counts={{ enqueued: 409, dequeued: 409 }} />
      </BoxNode>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const joins = [...canvasElement.querySelectorAll<HTMLElement>("[data-box-node]")].map((box) => box.dataset.join);
    await expect(joins).toEqual(["bottom", "top"]);
  },
};
