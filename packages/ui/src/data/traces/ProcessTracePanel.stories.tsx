import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import {
  compileProcessRows,
  goProfileRecords,
  processDetailRows,
  processFacetSampleRows,
  stackRecords,
} from "./fixtures";
import { ProcessTraceDetailPane } from "./ProcessTraceDetailPane";
import { ProcessTracePanel, type ProcessTracePanelProps } from "./ProcessTracePanel";

const meta: Meta<typeof ProcessTracePanel> = {
  title: "Data/Traces/ProcessTracePanel",
  component: ProcessTracePanel,
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "The Processes view of a run: `ProcessTraceTree` beside the selected process's `ProcessTraceDetail` with a resizable split, stacked when narrow. It is read-only unless the host passes `onCollectStack` or `onRefreshFacets`, and takes host links and sections per process. Data arrives by props; `useProcessTrace` reads a Telltale process capture in the same shape.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ProcessTracePanel>;

function Panel(props: Partial<ProcessTracePanelProps>) {
  return (
    <div className="h-screen min-h-0">
      <ProcessTracePanel nodes={processDetailRows} samples={processFacetSampleRows} stacks={stackRecords} {...props} />
    </div>
  );
}

export const ReadOnly: Story = {
  render: () => <Panel />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText("go", { selector: "span" }));
    await expect(canvas.getByRole("heading", { name: "go" })).toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "Refresh facets" })).not.toBeInTheDocument();
  },
};

function LiveCapture() {
  const [selectedKey, setSelectedKey] = useState<string | null>("100:1");
  return (
    <Panel
      selectedKey={selectedKey}
      onSelect={setSelectedKey}
      onCollectStack={() => {}}
      onRefreshFacets={() => {}}
      goprof={goProfileRecords}
      goprofExportUrl="#pprof"
      renderLinks={(node) => (
        <a className="text-xs text-primary hover:underline" href={`#step-${node.pid}`}>
          Test step: go test ./pkg/...
        </a>
      )}
    />
  );
}

export const LiveWithHostExtras: Story = {
  render: () => <LiveCapture />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Refresh facets" })).toBeInTheDocument();
    await expect(canvas.getByRole("link", { name: "Test step: go test ./pkg/..." })).toBeInTheDocument();
    await expect(canvas.getByText("Go profiles")).toBeInTheDocument();
  },
};

const compilers = compileProcessRows(500);

export const ManyCompilers: Story = {
  render: () => <Panel nodes={compilers} samples={[]} stacks={[]} />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("501 processes")).toBeInTheDocument();
  },
};

/** The right-hand side alone, for a host that shows the tree elsewhere. */
export const DetailPaneOnly: Story = {
  render: () => (
    <div className="h-screen min-h-0">
      <ProcessTraceDetailPane node={processDetailRows[1]!} samples={processFacetSampleRows} onRefreshFacets={() => {}} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("button", { name: "Refresh facets" })).toBeInTheDocument();
  },
};

export const Loading: Story = {
  render: () => <Panel nodes={[]} samples={[]} loading />,
};

export const Empty: Story = {
  render: () => <Panel nodes={[]} samples={[]} />,
};

export const FailedWithLastData: Story = {
  render: () => <Panel error="export process_metrics window failed (500): store is gone" retry={() => {}} />,
};

/** Nothing could be read, so there is no tree or detail to show beside the failure. */
export const FailedToRead: Story = {
  render: () => <Panel nodes={[]} samples={[]} error="read process stream (403): permission denied" retry={() => {}} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("permission denied");
    await expect(canvas.queryByRole("tree")).not.toBeInTheDocument();
  },
};

export const LoadingHistory: Story = {
  render: () => <Panel loadingHistory />,
};

export const Unavailable: Story = {
  render: () => <Panel nodes={[]} samples={[]} unavailable="Recorded before process details were kept" />,
};
