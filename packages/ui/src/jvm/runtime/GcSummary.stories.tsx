import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { METRICS } from "../fixtures/classes";
import { GcSummary } from "./GcSummary";

const meta = {
  title: "JVM/GcSummary",
  component: GcSummary,
  args: { collectors: METRICS.garbageCollectors },
} satisfies Meta<typeof GcSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Collectors: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("1842 · 21.3 s")).toBeInTheDocument();
  },
};

export const None: Story = { args: { collectors: [] } };

/** A collector the JVM cannot count or time reports -1; the protocol layer turns that into null and the tile says Unavailable. */
export const UnknownReadings: Story = {
  args: {
    collectors: [
      { name: "ZGC Cycles", collectionCount: null, collectionTime: null },
      { name: "ZGC Pauses", collectionCount: 31, collectionTime: null },
      { name: "Shenandoah Cycles", collectionCount: null, collectionTime: 2_400 },
      ...METRICS.garbageCollectors.slice(0, 1),
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Unavailable")).toBeInTheDocument();
    await expect(canvas.getByText("31 · Unavailable")).toBeInTheDocument();
    await expect(canvas.getByText("Unavailable · 2.4 s")).toBeInTheDocument();
  },
};
