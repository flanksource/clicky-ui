import { Button } from "../../../components/button";
import { Badge } from "../../../data/Badge";
import { CodeBlock } from "../../../data/CodeBlock";
import { JsonView } from "../../../data/JsonView";
import { ErrorDetails } from "../../../data/diagnostics/ErrorDetails";
import type { EvalError, EvalRequest, EvalResponse, ResultExpectation } from "../api.ts";
import { RUN_SHORTCUT_LABEL } from "../runShortcut";
import { ExpectationStrip } from "./ExpectationStrip.tsx";

interface ResultPanelProps {
  response: EvalResponse | null;
  request: EvalRequest | null;
  pending: boolean;
  /** The shown result predates the current source or input. */
  stale: boolean;
  onRun: () => void;
  expectation?: ResultExpectation | undefined;
}

export function ResultPanel({
  response,
  request,
  pending,
  stale,
  onRun,
  expectation,
}: ResultPanelProps) {
  const expected = expectation ? (
    <ExpectationStrip expectation={expectation} response={response} stale={stale} />
  ) : null;

  if (!response) {
    return (
      <div className="flex h-full flex-col">
        {expected}
        <div className="p-4">
          <p className="text-sm text-muted-foreground">
            {pending ? "Evaluating…" : "Type an expression, then run it."}
          </p>
          {stale && !pending ? (
            <Button onClick={onRun} size="sm" className="mt-3">
              Run ({RUN_SHORTCUT_LABEL})
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  if (response.error) {
    return (
      <div className="flex h-full flex-col">
        {expected}
        <div className="min-h-0 flex-1 overflow-auto p-4">
          <ResultError error={response.error} request={request} />
          {stale && !pending ? <div className="mt-2 flex justify-end"><StaleButton onRun={onRun} /></div> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2 text-xs text-muted-foreground">
        <Badge variant="outline">{response.durationMs.toFixed(2)} ms</Badge>
        {response.type ? (
          <Badge variant="outline">{response.type}</Badge>
        ) : null}
        {/* Without this, a result that no longer matches what is on screen is
            indistinguishable from one that does. */}
        {stale ? <StaleButton onRun={onRun} /> : null}
      </div>
      {expected}

      <div
        className={`min-h-0 flex-1 overflow-auto p-4 ${stale ? "opacity-50" : ""}`}
      >
        <ResultValue response={response} />
      </div>
    </div>
  );
}

export function StaleButton({ onRun, label = "Out of date — run again" }: { onRun: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onRun}
      className="ml-auto rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-700 hover:bg-amber-500/20 dark:text-amber-400"
      title={`Run (${RUN_SHORTCUT_LABEL})`}
    >
      {label}
    </button>
  );
}

export function ResultError({ error, request }: { error: EvalError; request: EvalRequest | null }) {
  return <ErrorDetails
    announce
    title={error.line ? `Error at line ${error.line}, column ${error.column}` : "Error"}
    diagnostics={{
      message: error.message,
      context: request ? [["Language", request.language]] : [],
      ...(request ? { details: [
        { label: "Expression", value: request.source },
        ...(request.input === undefined ? [] : [{ label: "Sample input", value: request.input }]),
      ] } : {}),
    }}
  />;
}

/**
 * The rendered string is what a gomplate caller receives. A structured result
 * is more readable as a tree, so hand those to JsonView and keep the raw
 * rendering below it.
 */
export function ResultValue({ response }: { response: EvalResponse }) {
  if (isStructured(response.value)) {
    return (
      <>
        <JsonView data={response.value} defaultOpenDepth={3} />
        <details className="mt-4">
          <summary className="cursor-pointer text-xs text-muted-foreground">
            Rendered string
          </summary>
          <div className="mt-2">
            <CodeBlock source={response.result} bare copyable={false} />
          </div>
        </details>
      </>
    );
  }
  return (
    <CodeBlock
      source={response.result || "(empty)"}
      language={languageOf(response.result)}
      copyable
    />
  );
}

function isStructured(value: unknown): boolean {
  return typeof value === "object" && value !== null;
}

/**
 * Templates render whole documents, so highlight the output when it is
 * recognisably YAML or JSON rather than showing a wall of grey.
 */
function languageOf(result: string): string | undefined {
  const trimmed = result.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return "json";
  if (/^[A-Za-z_][\w.-]*:\s/m.test(trimmed)) return "yaml";
  return undefined;
}
