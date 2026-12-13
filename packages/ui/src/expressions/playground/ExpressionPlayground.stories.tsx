import type { Meta, StoryObj } from "@storybook/react-vite";
import { UiFunction } from "../../icons";
import { MonacoProvider } from "../../monaco/MonacoProvider";
import { spec } from "../lang/index.ts";
import type { EvalRequest, EvalResponse } from "./api.ts";
import { ExpressionPlayground, type PlaygroundTab } from "./ExpressionPlayground.tsx";
import { LANGUAGES, type PlaygroundLanguage } from "./languages.ts";

// The editor worker is enough here: no language services are used.
function getEditorWorker(): Worker {
  return new Worker(new URL("monaco-editor/esm/vs/editor/editor.worker.js", import.meta.url), { type: "module" });
}

type Totals = { subtotal: number; tax: number };

/**
 * A host's own evaluator, in the browser: `subtotal + tax` style sums over the
 * input document. The rich value goes in `response.value`, which the custom
 * result renderer below reads.
 */
async function evaluateFormula({ source, input }: EvalRequest): Promise<EvalResponse> {
  const started = performance.now();
  const totals = Object.fromEntries(
    (input ?? "").split("\n").map((line) => line.split(":").map((part) => part.trim())).filter(([key, value]) => key && value),
  ) as Record<string, string>;
  const terms = source.split("+").map((term) => term.trim());
  const missing = terms.find((term) => !(term in totals));
  if (missing) {
    return { result: "", durationMs: performance.now() - started, error: { message: `"${missing}" is not in the input`, line: 1, column: source.indexOf(missing) + 1 } };
  }
  const sum = terms.reduce((acc, term) => acc + Number(totals[term]), 0);
  const value: Totals & { sum: number } = { subtotal: Number(totals.subtotal ?? 0), tax: Number(totals.tax ?? 0), sum };
  return { result: String(sum), value, type: "number", durationMs: performance.now() - started };
}

const formula: PlaygroundLanguage = {
  id: "formula",
  label: "Formula",
  icon: UiFunction,
  section: "Formulas",
  editorLanguage: "story-formula",
  evalLanguage: "formula",
  description: "A host formula language evaluated in the browser",
  editorRows: 3,
  evaluate: evaluateFormula,
  registerEditorLanguage: (monaco) => {
    if (monaco.languages.getLanguages().some((language) => language.id === "story-formula")) return;
    monaco.languages.register({ id: "story-formula" });
    monaco.languages.setMonarchTokensProvider("story-formula", {
      tokenizer: { root: [[/\b(subtotal|tax|total)\b/, "variable"], [/\d+/, "number"], [/\+/, "operator"]] },
    });
  },
};

const breakdownTab: PlaygroundTab = {
  id: "breakdown",
  label: "Breakdown",
  visible: (language) => language.id === "formula",
  render: ({ evaluator }) => {
    const value = evaluator.response?.value as (Totals & { sum: number }) | undefined;
    return value ? (
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 p-4 text-sm">
        <dt className="text-muted-foreground">Subtotal</dt><dd>{value.subtotal}</dd>
        <dt className="text-muted-foreground">Tax</dt><dd>{value.tax}</dd>
        <dt className="font-medium">Sum</dt><dd className="font-medium">{value.sum}</dd>
      </dl>
    ) : (
      <p className="p-4 text-sm text-muted-foreground">Run the formula to see its breakdown.</p>
    );
  },
};

const meta = {
  title: "Expressions/ExpressionPlayground extension",
  component: ExpressionPlayground,
  tags: ["autodocs", "browser"],
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "A host language beside the packaged ones: `PlaygroundLanguage.evaluate` runs it, `registerEditorLanguage` teaches Monaco its syntax, `renderResult` replaces the Result body and `tabs` adds output tabs. The packaged CEL and Go template languages keep working unchanged.",
      },
    },
  },
  decorators: [
    (Story) => (
      <MonacoProvider getWorker={getEditorWorker}>
        <div className="h-[34rem]"><Story /></div>
      </MonacoProvider>
    ),
  ],
} satisfies Meta<typeof ExpressionPlayground>;

export default meta;
type Story = StoryObj<typeof meta>;

const common = { examples: [], spec, executionMode: "automatic" } as const;

/** A host language with its own evaluator, result renderer and extra tab. */
export const HostLanguage: Story = {
  args: {
    ...common,
    languages: [formula],
    defaultValue: { language: "formula", source: "subtotal + tax", input: "subtotal: 120\ntax: 24" },
    renderResult: ({ evaluator, defaultResult }) => {
      const sum = (evaluator.response?.value as { sum?: number } | undefined)?.sum;
      return (
        <div className="flex h-full flex-col">
          {sum !== undefined ? <div className="border-b border-border px-4 py-3 text-2xl font-semibold tabular-nums">{sum.toFixed(2)}</div> : null}
          <div className="min-h-0 flex-1">{defaultResult}</div>
        </div>
      );
    },
    tabs: [breakdownTab],
  },
};

/** The host language next to the packaged CEL and Go template ones, each with its evaluator. */
export const MixedWithPackagedLanguages: Story = {
  args: {
    ...common,
    languages: [formula, ...LANGUAGES.slice(0, 1)],
    evaluate: async ({ source }) => ({ result: `host evaluated: ${source}`, durationMs: 1 }),
    defaultValue: { language: "formula", source: "subtotal + tax", input: "subtotal: 120\ntax: 24" },
    tabs: [breakdownTab],
  },
};
