import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { JvmDiagnosticsWorkspace, type JvmDiagnosticsSection } from "./JvmDiagnosticsWorkspace";

const section = (id: string, label: string, count?: number): JvmDiagnosticsSection => ({
  id,
  label,
  ...(count !== undefined ? { count } : {}),
  render: () => <p className="p-3 text-xs">{label} section</p>,
});

const FEW = [section("threads", "Threads", 14), section("mbeans", "MBeans"), section("logging", "Logging", 3)];
const MANY = [
  ...FEW,
  ...["Runtime", "Classes", "Patches", "Expression", "Memory", "GC", "Pools", "Sessions", "Findings", "Traces", "Settings"].map((label, index) =>
    section(label.toLowerCase(), label, index % 3 === 0 ? index + 1 : undefined),
  ),
];

type Args = { sections: JvmDiagnosticsSection[]; initial: string; width: number };

function Demo({ sections, initial, width }: Args) {
  const [active, setActive] = useState(initial);
  return (
    <div data-testid="workspace-frame" className="h-[220px] border border-border" style={{ width }}>
      <JvmDiagnosticsWorkspace sections={sections} active={active} onActiveChange={setActive} header={<h2 className="px-3 pt-2 text-sm font-semibold">orders-service</h2>} />
    </div>
  );
}

const meta = {
  title: "JVM/JvmDiagnosticsWorkspace",
  component: Demo,
  args: { sections: FEW, initial: "threads", width: 720 },
} satisfies Meta<typeof Demo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SectionCounts: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("tab", { name: "Threads 14" })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("tab", { name: "MBeans" }));
    await expect(canvas.getByText("MBeans section")).toBeInTheDocument();
  },
};

// Layout assertions (scrollWidth, computed overflow) need a real layout engine: the `browser` tag runs this in headless Chrome.
export const ManyTabsScrollAtNarrowWidth: Story = {
  tags: ["browser"],
  args: { sections: MANY, width: 360 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const tablist = canvas.getByRole("tablist");
    const frame = canvas.getByTestId("workspace-frame");
    // The tabs really are wider than the row, and the row scrolls rather than pushing its container wider.
    await expect(tablist.scrollWidth).toBeGreaterThan(tablist.clientWidth);
    await expect(getComputedStyle(tablist).overflowX).toBe("auto");
    await expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
  },
};
