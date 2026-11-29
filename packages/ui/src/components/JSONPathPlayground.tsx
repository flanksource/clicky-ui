import { useCallback, useMemo, useRef, useState } from "react";
import { cn } from "../lib/utils";
import { Icon } from "../data/Icon";
import { initialInput, rowSamples } from "../expressions/playground/hostEvaluation";
import { LazyEmbeddedPlayground } from "../expressions/playground/LazyEmbeddedPlayground";
import type { FormatPath } from "../expressions/playground/api";
import { UiInfo, UiWarningTriangle } from "../icons";
import { Modal } from "../overlay/Modal";
import { Button } from "./button";
import { jsonPathPlaygroundEvaluator } from "./jsonPathPlaygroundEvaluator";

/** What evaluating an expression against one row reports back. */
export interface JSONPathEvalResult {
  matches: unknown[];
  count: number;
  /** Why the expression could not be evaluated — a parse error is an answer, not a failure. */
  error?: string;
  /** Backend field the expression addresses, when it addresses one rather than selecting a set. */
  filterField?: string;
}

export interface JSONPathEvalRequest {
  jsonpath: string;
  /** Column the path is rooted at, when it addresses a decoded JSON-encoded column. */
  source?: string;
  row: unknown;
}

export interface JSONPathPlaygroundProps {
  open: boolean;
  onClose: () => void;
  /** Sampled rows to browse. "All samples" appears once there is more than one. */
  rows: unknown[];
  /** The expression the field currently holds. */
  value: string;
  /** Commits the drafted expression, along with the column it must be rooted at. */
  onCommit: (path: string, context: { root?: string }) => void;
  /**
   * True when `onCommit` writes the root itself. It only changes what the
   * dialog says about a path that descends into an encoded column: that the
   * root will be recorded, rather than instructing the author to go and record
   * it. Consumers that drop the root leave this unset and keep the warning.
   */
  assignsRoot?: boolean;
  /**
   * The column the field's path is *already* rooted at — its saved `source`.
   *
   * Without it the dialog evaluates from the row while the value it was opened
   * with is written against a decoded column, so a column that works perfectly
   * well reports no matches and an author is invited to fix it.
   */
  source?: string;
  /**
   * Evaluates the draft against the input row, on the backend that will run it.
   * Without it the dialog can pick a path from the object graph but not preview
   * what it selects, and says so instead of guessing.
   */
  evaluate?: (request: JSONPathEvalRequest) => Promise<JSONPathEvalResult>;
  title?: string;
}

/**
 * The full-size counterpart to the inline JSONPath dropdown: the expression
 * playground, run on the backend that will read the path.
 *
 * The dropdown is a preview and caps its walk to stay instant; the playground's
 * object graph browses the row with no depth limit, every array element and
 * every property, and descends into a column that holds JSON as text. Picking a
 * node out of one records the column the path is rooted at, which the backend
 * needs alongside the path.
 */
export function JSONPathPlayground(props: JSONPathPlaygroundProps) {
  return props.open ? <OpenPlayground {...props} /> : null;
}

function OpenPlayground({
  onClose,
  rows,
  value,
  onCommit,
  assignsRoot,
  source,
  evaluate,
  title = "JSONPath playground",
}: JSONPathPlaygroundProps) {
  // Mounted only while open, so reopening starts from whatever the field holds
  // now rather than from the last session's draft.
  const [draft, setDraft] = useState(value);
  // What the author last picked from the object graph. Nothing picked leaves the
  // path rooted where the column already says it is; a node outside an encoded
  // column is rooted nowhere, and a node inside one at that column.
  const [picked, setPicked] = useState<{ root: string | undefined } | null>(null);
  const [lastResult, setLastResult] = useState<JSONPathEvalResult | null>(null);

  // Hand-editing the expression keeps the pick: an author who descended into an
  // encoded column and is now tuning the path inside it still means that column.
  // It is never silent — the banner below names it.
  const root = picked ? picked.root : source;
  // Only a root nobody has recorded yet is a warning: one the column already
  // declares, or one this dialog is about to write, is just context.
  const rootPending = root !== undefined && root !== source && !assignsRoot;

  // Read when each evaluation starts, not when the evaluator is built: the pick
  // that changes it lands between two runs.
  const rootRef = useRef(root);
  rootRef.current = root;

  const samples = useMemo(() => rowSamples(rows), [rows]);
  const input = initialInput(samples);
  const run = useMemo(
    () =>
      jsonPathPlaygroundEvaluator({
        evaluate,
        root: () => rootRef.current,
        onEvaluated: (result) => setLastResult(result.error ? null : result),
      }),
    [evaluate],
  );
  const formatPath = useCallback<FormatPath>((_segments, node) => {
    setPicked({ root: node.root });
    return node.path;
  }, []);

  const commit = () => {
    onCommit(draft, root === undefined ? {} : { root });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      size="full"
      scrollBody={false}
      className="h-[85vh]"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={commit} disabled={draft.trim() === ""}>
            Apply
          </Button>
        </div>
      }
    >
      <div className="flex h-full min-h-0 flex-col gap-2">
        {rows.length === 0 && (
          <p className="shrink-0 text-xs text-muted-foreground">
            Nothing sampled yet — the input starts as {"{}"}. Run a sample to browse a real row.
          </p>
        )}
        {root !== undefined && <RootBanner root={root} source={source} assignsRoot={assignsRoot} pending={rootPending} />}
        {evaluate && lastResult && <MatchLine result={lastResult} />}
        <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border">
          <LazyEmbeddedPlayground
            language="jsonpath"
            source={value}
            input={input}
            onSourceChange={setDraft}
            evaluate={run}
            samples={samples}
            formatPath={formatPath}
            {...(evaluate ? {} : { executionMode: "explicit" as const })}
          />
        </div>
      </div>
    </Modal>
  );
}

/**
 * A path rooted inside a column that holds JSON as text cannot be read from the
 * row directly: the backend reaches it by way of the column's `source`, so the
 * two are committed together. This says which column, and whose job it is to
 * record it.
 */
function RootBanner({
  root,
  source,
  assignsRoot,
  pending,
}: {
  root: string;
  source: string | undefined;
  assignsRoot: boolean | undefined;
  pending: boolean;
}) {
  return (
    <p
      className={cn(
        "flex shrink-0 items-start gap-1.5 rounded-md border px-2 py-1.5 text-xs text-foreground",
        pending ? "border-amber-600/40 bg-amber-500/10" : "border-border bg-muted/40",
      )}
    >
      <Icon
        icon={pending ? UiWarningTriangle : UiInfo}
        className={cn("mt-0.5 shrink-0", pending ? "text-amber-600" : "text-muted-foreground")}
      />
      <span>
        This path is rooted inside <code className="font-mono">{root}</code>, a column holding JSON as text.{" "}
        {root === source ? (
          <>
            That is already the column's <code className="font-mono">Source</code>.
          </>
        ) : assignsRoot ? (
          <>
            Applying it sets the column's <code className="font-mono">Source</code> to{" "}
            <code className="font-mono">{root}</code>.
          </>
        ) : (
          <>
            The column's <code className="font-mono">Source</code> must be set to{" "}
            <code className="font-mono">{root}</code> for it to resolve.
          </>
        )}
      </span>
    </p>
  );
}

/** What the playground's result cannot say: how many matches, and whether the path can drive a filter. */
function MatchLine({ result }: { result: JSONPathEvalResult }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <span className={cn(result.count === 0 && "text-muted-foreground")}>
        {`${result.count} match${result.count === 1 ? "" : "es"}`}
      </span>
      <span className="text-muted-foreground">
        {result.filterField ? (
          <>
            Filterable as <code className="font-mono text-foreground">{result.filterField}</code>
          </>
        ) : (
          "Selects a set — not filterable unless the column declares filter.field"
        )}
      </span>
    </div>
  );
}
