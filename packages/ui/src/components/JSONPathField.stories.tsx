import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { goTemplatePathFor } from "../expressions/goTemplatePath";
import { MonacoProvider } from "../monaco/MonacoProvider";
import { celPathFor } from "../profiles/cel/celPath";
import { JSONPathField, type JSONPathNode } from "./JSONPathField";
import { JSONPathPlaygroundProvider, type JSONPathEvalRequest, type JSONPathEvalResult } from "./jsonPathPlaygroundContext";
import { JSONPathPlayground } from "../expressions/playground/JSONPathPlayground";
import { literalSegments } from "./jsonPathTree";

const SAMPLE = {
  messages: [
    {
      payload: { text: "Hello from Clicky UI" },
      destination: "DIQueue",
      "tenant-id": 7,
    },
  ],
};

// Shaped to show what the dropdown cannot: a branch past its 12-level cap, an
// array whose interesting element is not [0], and a column carrying a document
// as text.
const DEEP_SAMPLE = {
  id: "req-4711",
  events: [
    { type: "received", at: "2026-08-07T09:00:00Z" },
    { type: "enriched", at: "2026-08-07T09:00:01Z", by: "pipeline" },
    { type: "delivered", at: "2026-08-07T09:00:04Z", attempts: 3 },
  ],
  payload: JSON.stringify({ policy: { number: "P-1000", status: "ACTIVE" }, premium: 421.5 }),
  trace: nest(18, { span: "leaf", duration_ms: 12 }),
};

function nest(depth: number, leaf: unknown): unknown {
  let value = leaf;
  for (let i = 0; i < depth; i += 1) value = { child: value };
  return value;
}

/**
 * Stand-in for the backend evaluator so the preview pane is demonstrable
 * offline. It resolves literal key chains only — the real evaluator runs the
 * same JSONPath library the query engine does, and handles wildcards, descents
 * and filter expressions this cannot.
 */
async function demoEvaluate({ jsonpath, source, row }: JSONPathEvalRequest): Promise<JSONPathEvalResult> {
  const segments = literalSegments(jsonpath);
  if (!segments) {
    return { matches: [], count: 0, error: "This demo evaluator only resolves literal key chains." };
  }
  let value: unknown = row;
  if (source) {
    const encoded = (value as Record<string, unknown>)[source];
    value = typeof encoded === "string" ? JSON.parse(encoded) : encoded;
  }
  for (const segment of segments) {
    if (value === null || typeof value !== "object") return { matches: [], count: 0 };
    value = (value as Record<string | number, unknown>)[segment];
  }
  if (value === undefined) return { matches: [], count: 0 };
  const filterField = [source, ...segments].filter(Boolean).join(".");
  return { matches: [value], count: 1, ...(filterField ? { filterField } : {}) };
}

// Storybook renders docs in an iframe, so a link must target the top window to
// navigate the manager rather than the preview.
const PLAYGROUND_STORY_URL = "/?path=/story/controls-jsonpathfield--playground";
const EXPRESSION_PLAYGROUND_URL = "/?path=/docs/expressions-expressionplayground-extension--docs";

function StoryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_top" className="font-medium text-primary underline-offset-2 hover:underline">
      {children}
    </a>
  );
}

interface PickerExampleProps {
  id: string;
  label: string;
  initialValue: string;
  hint: ReactNode;
  getPath?: (node: JSONPathNode) => string;
}

// The same picker in a different dialect: `getPath` projects the clicked node
// into the text the field holds, so CEL and Go template pickers are the JSONPath
// field with another projection, not another component.
function PickerExample({ id, label, initialValue, hint, getPath }: PickerExampleProps) {
  const [value, setValue] = useState(initialValue);
  return (
    <div className="w-96 space-y-density-2">
      <label className="text-sm font-medium" htmlFor={id}>{label}</label>
      <JSONPathField
        id={id}
        aria-label={label}
        json={SAMPLE}
        value={value}
        onChange={setValue}
        {...(getPath ? { getPath } : {})}
        inputClassName="font-mono"
      />
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function JSONPathFieldExample() {
  return (
    <PickerExample
      id="json-path-story"
      label="Message body"
      initialValue="$.messages[0].payload"
      hint={
        <>
          Type a JSONPath or browse the uploaded sample. Try the full{" "}
          <StoryLink href={PLAYGROUND_STORY_URL}>JSONPath playground</StoryLink> or the{" "}
          <StoryLink href={EXPRESSION_PLAYGROUND_URL}>expression playground</StoryLink>.
        </>
      }
    />
  );
}

function CelPickerExample() {
  return (
    <PickerExample
      id="cel-path-story"
      label="Message body (CEL)"
      initialValue="row.messages[0].payload"
      getPath={(node) => celPathFor(node)}
      hint={
        <>
          Browse the sample; the picked node is written as the CEL that reads it off{" "}
          <code className="font-mono">row</code>. Try it in the{" "}
          <StoryLink href={EXPRESSION_PLAYGROUND_URL}>expression playground</StoryLink>.
        </>
      }
    />
  );
}

function GoTemplatePickerExample() {
  return (
    <PickerExample
      id="go-template-path-story"
      label="Message body (Go template)"
      initialValue="{{ (index .messages 0).payload }}"
      getPath={goTemplatePathFor}
      hint={
        <>
          Browse the sample; the picked node is written as the Go template action that prints it. Try it in the{" "}
          <StoryLink href={EXPRESSION_PLAYGROUND_URL}>expression playground</StoryLink>.
        </>
      }
    />
  );
}

// The playground's editors are Monaco, which needs its workers configured by the
// host; the editor worker is enough here (no language services are used).
function getEditorWorker(): Worker {
  return new Worker(new URL("monaco-editor/esm/vs/editor/editor.worker.js", import.meta.url), { type: "module" });
}

function JSONPathPlaygroundExample() {
  const [value, setValue] = useState("$.events[0].type");
  const [source, setSource] = useState<string | undefined>(undefined);
  return (
    <MonacoProvider getWorker={getEditorWorker}>
    <JSONPathPlaygroundProvider playground={JSONPathPlayground}>
    <div className="w-96 space-y-density-2">
      <label className="text-sm font-medium" htmlFor="json-path-playground-story">Column value</label>
      <JSONPathField
        id="json-path-playground-story"
        aria-label="Column value"
        json={DEEP_SAMPLE}
        rows={[DEEP_SAMPLE, { ...DEEP_SAMPLE, id: "req-4712", retried: true }]}
        value={value}
        onChange={(next) => {
          setValue(next);
          setSource(undefined);
        }}
        onSelectPath={(next, { root }) => {
          setValue(next);
          setSource(root);
        }}
        evaluate={demoEvaluate}
        inputClassName="font-mono"
      />
      <p className="text-xs text-muted-foreground">
        Open the dropdown, then <strong>Open playground…</strong>: it descends past{" "}
        <code className="font-mono">$.trace</code>&apos;s 18 levels, lists every{" "}
        <code className="font-mono">$.events</code> element, and reads into{" "}
        <code className="font-mono">$.payload</code>, which holds JSON as text. It is the full expression
        playground: <strong>Object graph</strong> inserts a node&apos;s path, and <strong>All samples</strong> runs
        the path against both sampled rows.
      </p>
      <p className="text-xs text-muted-foreground">
        source: <code className="font-mono">{source ?? "—"}</code>
      </p>
    </div>
    </JSONPathPlaygroundProvider>
    </MonacoProvider>
  );
}

const meta = {
  title: "Controls/JSONPathField",
  component: JSONPathField,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "An editable JSONPath input with a tree dropdown generated from a caller-provided JSON sample. Consumers can constrain selectable nodes and project generated paths. The dropdown caps its walk so it opens instantly; its footer opens the full expression playground (Monaco editors, object graph, all samples), which browses the document with no limit and previews what the expression selects. The playground is opt-in so this entry stays Monaco-free: wrap the field in JSONPathPlaygroundProvider with JSONPathPlayground from @flanksource/clicky-ui/expressions/playground, and provide Monaco's workers through MonacoProvider. Without the provider the field has no Open playground action (see the Default story). The CEL and GoTemplate stories reuse the same picker with `getPath` projecting a clicked node into a CEL accessor (celPathFor) or a Go template action (goTemplatePathFor), including the decoder a JSON-encoded column needs.",
      },
    },
  },
  render: () => <JSONPathFieldExample />,
} satisfies Meta<typeof JSONPathField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Playground: Story = { render: () => <JSONPathPlaygroundExample /> };

export const CEL: Story = { render: () => <CelPickerExample /> };

export const GoTemplate: Story = { render: () => <GoTemplatePickerExample /> };
