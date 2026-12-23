import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { SqlSessionDetail } from "./SqlSessionDetail";
import type { SqlSessionDetailData } from "./sql-session";
import { sqlSessionDetail, sqlSessionProcess, type SqlSessionDetailOptions } from "./sql-session.fixtures";

const GIB = 1024 ** 3;
const LIVE = { name: "Live" };

/** A loader that returns one scripted sample per call, 15 s of server time apart. */
function script(sample: (call: number) => SqlSessionDetailOptions): () => Promise<SqlSessionDetailData> {
  let call = 0;
  return async () => {
    const n = call++;
    return sqlSessionDetail({ at: n * 15, ...sample(n) });
  };
}

const meta = {
  title: "Data/Diagnostics/SqlSessionDetail",
  component: SqlSessionDetail,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "The body of a SQL Server session dialog: its properties, state and SQL. A Live switch, placed in the dialog header, polls loadDetail while on: state follows the samples and graphs of tempdb, transaction log, CPU and reads appear, with undo progress during a rollback.",
      },
    },
  },
  args: { process: sqlSessionProcess, loadDetail: script(() => ({})), pollMs: 1000 },
  decorators: [(Story) => <div className="max-w-4xl"><Story /></div>],
} satisfies Meta<typeof SqlSessionDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("switch", LIVE)).not.toBeChecked();
    await expect(canvas.queryByRole("region", { name: "TempDB" })).toBeNull();
  },
};

export const TrackingGrowingTempdb: Story = {
  args: {
    loadDetail: script((n) => ({ userBytes: (n + 1) * 3 * GIB, internalBytes: n * GIB, logUsedBytes: (2 + n) * GIB })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("switch", LIVE));
    await expect(await canvas.findByRole("region", { name: "TempDB" })).toBeInTheDocument();
    await expect((await canvas.findAllByText(/\+.*\/min/, undefined, { timeout: 4000 })).length).toBeGreaterThan(0);
  },
};

export const RollingBack: Story = {
  args: {
    loadDetail: script((n) => ({ rollback: true, percentComplete: 20 + n * 5, estimatedRemainingMs: 240_000 - n * 15_000, logUsedBytes: (6 - n) * GIB })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("switch", LIVE));
    await expect(await canvas.findByRole("region", { name: "Undo" })).toBeInTheDocument();
  },
};

export const RollbackEstimatedFromLogUse: Story = {
  args: { loadDetail: script((n) => ({ rollback: true, logUsedBytes: (6 - n) * GIB })) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("switch", LIVE));
    await expect(await canvas.findByText(/estimate from log use/, undefined, { timeout: 4000 })).toBeInTheDocument();
  },
};

export const LoadError: Story = {
  args: {
    loadDetail: async () => {
      throw new Error("VIEW SERVER STATE permission was denied on object 'server', database 'master'.");
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("switch", LIVE));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("VIEW SERVER STATE");
    await expect(canvas.getByText("svc@db-1")).toBeInTheDocument();
  },
};
