import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { MonacoProvider } from "../../monaco/MonacoProvider";
import { CelTestButton } from "./celEditor";
import { profileCelEnvironment, type CelEnvironment, type CelResponse } from "./celExpression";

const ROWS = [
  { message: "Timeout after 5006ms", level: "ERROR", "@timestamp": "2026-08-07T09:00:00Z" },
  { message: "\tat com.acme.pay.Gateway.charge", level: "ERROR", "@timestamp": "2026-08-07T09:00:01Z" },
  { message: "Timeout after 31ms", level: "WARN", "@timestamp": "2026-08-07T09:00:04Z" },
];

/**
 * Stand-in for the profile service so the tester is demonstrable offline. It
 * reads a single field (`row.level`, `row["@timestamp"]`) and nothing else — the
 * real engine is the one that will run the column, which is why the tester
 * evaluates there and not in the browser.
 */
const READ = /^row(?:\.(\w+)|\["([^"]+)"\])$/;

const demoEnvironment: CelEnvironment = {
  ...profileCelEnvironment("row"),
  evaluate: async (cel, rows): Promise<CelResponse> => {
    const match = READ.exec(cel.trim());
    if (!match) {
      return { results: rows.map((_, index) => ({ index, error: "This demo engine only reads one field of the row, like row.level." })) };
    }
    const key = (match[1] ?? match[2])!;
    return {
      results: rows.map((row, index) => {
        const value = (row as Record<string, unknown>)[key];
        return value === undefined ? { index, type: "null" } : { index, value, type: typeof value === "string" ? "string" : "double" };
      }),
    };
  },
};

// The playground's editors are Monaco, which needs its workers configured by the
// host; the editor worker is enough here (no language services are used).
function getEditorWorker(): Worker {
  return new Worker(new URL("monaco-editor/esm/vs/editor/editor.worker.js", import.meta.url), { type: "module" });
}

function CelTesterExample() {
  const [expression, setExpression] = useState("row.level");
  return (
    <MonacoProvider getWorker={getEditorWorker}>
      <div className="w-[28rem] space-y-density-2">
        <div className="flex items-center gap-1.5">
          <input
            aria-label="CEL expression"
            className="w-full rounded border border-border bg-card px-2 py-1 font-mono text-xs"
            value={expression}
            onChange={(event) => setExpression(event.target.value)}
          />
          <CelTestButton value={expression} scope={demoEnvironment} rows={ROWS} title="severity" onChange={setExpression} />
        </div>
        <p className="text-xs text-muted-foreground">
          <strong>Test</strong> opens the full expression playground on the first sampled row. <strong>All samples</strong>{" "}
          runs the expression against each row and walks the ones that produce nothing; <strong>Object graph</strong> inserts
          a field&apos;s path, quoted the way CEL needs (<code className="font-mono">row[&quot;@timestamp&quot;]</code>).
        </p>
      </div>
    </MonacoProvider>
  );
}

const meta = {
  title: "Profiles/CEL tester",
  component: CelTestButton,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "The Test button beside a CEL expression. It opens the full expression playground (Monaco editors, object graph, functions) with the sampled rows as its samples, and evaluates on the engine that runs the column. Apply writes the edited expression back.",
      },
    },
  },
  render: () => <CelTesterExample />,
} satisfies Meta<typeof CelTestButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
