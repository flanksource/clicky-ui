import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { UiEndpoint, UiQueue } from "../../icons";
import { BoxNode } from "./BoxNode";
import { QueueStats } from "./FlowMetrics";
import { WorkloadNode, type WorkloadNodeWorkload } from "./WorkloadNode";

const ICON_CLASS = "h-5 w-5 shrink-0";
const SERVICE = "#0D9488";

const CONSUMER: WorkloadNodeWorkload = {
  id: "orders-api",
  name: "orders-api",
  subtitle: "…/v1/orders",
  color: SERVICE,
  icon: <UiEndpoint className={`${ICON_CLASS} text-teal-600`} />,
  metrics: { red: { requests: 42, errorRate: 0.4, duration: { avg: 45, p95: 120, max: 380 }, direction: "consume", label: "consume" } },
  children: [{ id: "orders-health", name: "/actuator/health", metrics: { red: { requests: 6, errorRate: 0, duration: { avg: 3, p95: 5, max: 9 } } } }],
};

/** A connector between two boxes: a hairline ending in an arrowhead, drawn with border utilities. */
function FlowArrow() {
  return (
    <div className="flex w-12 shrink-0 items-center text-muted-foreground" data-flow-arrow="">
      <div className="h-px flex-1 bg-current" />
      <div className="size-0 border-y-4 border-l-[6px] border-y-transparent border-l-current" />
    </div>
  );
}

const meta = {
  title: "Data/Flow/HorizontalFlow",
  decorators: [(Story) => <div className="overflow-x-auto p-density-4"><Story /></div>],
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Boxes placed left to right with `flex items-center`, joined by arrows. The workload hangs its parts below
 * (`hangChildren`), so its layout box is the workload alone and all three boxes stay on one centre line.
 */
export const LeftToRight: Story = {
  tags: ["browser"],
  render: () => (
    <div className="flex items-center pb-24" data-flow="">
      <BoxNode className="w-56 border-l-orange-600" title="ORDERS.REQUEST" subtitle="queue" icon={<UiQueue className={`${ICON_CLASS} text-orange-600`} />}>
        <QueueStats counts={{ size: 740, enqueued: 412, dequeued: 409, dlq: 3, per: "/s" }} />
      </BoxNode>
      <FlowArrow />
      <WorkloadNode className="w-60" workload={CONSUMER} hangChildren />
      <FlowArrow />
      <BoxNode className="w-56 border-l-purple-600" title="ORDERS.REPLY" subtitle="reply queue" icon={<UiQueue className={`${ICON_CLASS} text-purple-600`} />}>
        <QueueStats counts={{ enqueued: 409, dequeued: 409 }} />
      </BoxNode>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const boxes = [...canvasElement.querySelectorAll<HTMLElement>("[data-flow] > [data-box-node], [data-flow] > [data-workload-node]")].map((node) => node.getBoundingClientRect());
    const lefts = boxes.map((rect) => rect.left);
    const centres = boxes.map((rect) => Math.round(rect.top + rect.height / 2));
    await expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
    await expect(new Set(centres).size).toBeLessThanOrEqual(2);
  },
};
