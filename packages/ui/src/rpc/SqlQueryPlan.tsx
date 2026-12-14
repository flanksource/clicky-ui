import { useState } from "react";
import { UiChevronRight } from "../icons";
import type { ReactNode } from "react";
import {
  describeMissingIndex,
  describeWarning,
  operatorReads,
  rowsDiverge,
  totalLogicalReads,
  type MissingIndex,
  type PlanOperator,
  type PlanStatement,
  type QueryPlan,
} from "./showplan";
import { cn } from "../lib/utils";

// SqlQueryPlan renders an already-fetched, already-parsed showplan. It is the
// ONE plan renderer: every producer of a QueryPlan feeds it here rather than
// growing its own operator tree.
//
// The three producers are the explain endpoint (SET SHOWPLAN_XML), `sql
// --show-plan` (SET STATISTICS XML), and the plan cache
// (sys.dm_exec_query_plan). All three decode server-side into the same
// database.QueryPlan, so the difference between them is where the plan came
// from, never how it looks.
export function SqlQueryPlan({
  plan,
  planXml,
  renderIndexAction,
  showStats = false,
}: {
  renderIndexAction?: ((index: MissingIndex) => ReactNode) | undefined;
  plan?: QueryPlan | undefined;
  /** Raw ShowPlanXML, rendered as a fallback when the tree could not be built. */
  planXml?: string | undefined;
  /** Show the SET STATISTICS IO/TIME lines, which only an actual plan carries. */
  showStats?: boolean;
}) {
  // One statement per capture in practice; render the first that has a tree.
  const statement: PlanStatement | undefined = plan?.statements?.find(
    (s) => s.root,
  );
  const tree = statement?.root;

  return (
    <>
      {tree ? (
        <div className="p-3">
          <PlanSummary statement={statement} />
          <PlanTree node={tree} depth={0} />
        </div>
      ) : planXml ? (
        <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap p-3 text-xs">
          {planXml}
        </pre>
      ) : null}

      <MissingIndexes
        renderIndexAction={renderIndexAction}
        indexes={statement?.missingIndexes}
      />
      <PlanSection
        title="Warnings"
        lines={statement?.warnings?.map(describeWarning)}
        tone="warn"
      />
      <PlanSection
        title="Statistics used"
        lines={statement?.statsUsed
          ?.filter(
            (s) =>
              s.modificationCount > 0 ||
              (s.samplingPercent > 0 && s.samplingPercent < 100),
          )
          .map(
            (s) =>
              `${s.statistics} on ${s.table} — ${formatCount(s.modificationCount)} modifications` +
              (s.samplingPercent < 100
                ? `, ${s.samplingPercent.toFixed(1)}% sampled`
                : "") +
              (s.lastUpdate ? `, updated ${s.lastUpdate}` : ""),
          )}
      />
      <PlanSection
        title="Waits"
        lines={statement?.waits
          ?.filter((w) => w.timeMs > 0)
          .sort((a, b) => b.timeMs - a.timeMs)
          .map(
            (w) =>
              `${w.type} ${formatCount(w.timeMs)}ms over ${formatCount(w.count)} waits`,
          )}
      />
      {showStats && (
        <PlanSection title="Statistics IO / TIME" lines={plan?.stats} />
      )}
    </>
  );
}

// The statement-level totals: what the whole query cost, which no single
// operator row carries.
export function PlanSummary({
  statement,
}: {
  statement?: PlanStatement | undefined;
}) {
  if (!statement) return null;
  const parts: string[] = [];
  if (statement.timeStats) {
    parts.push(`elapsed ${formatCount(statement.timeStats.elapsedMs)}ms`);
    parts.push(`cpu ${formatCount(statement.timeStats.cpuMs)}ms`);
  }
  const reads = totalLogicalReads(statement);
  if (reads > 0) parts.push(`${formatCount(reads)} reads`);
  if (statement.root)
    parts.push(`cost ${statement.root.estimate.subtreeCost.toFixed(4)}`);
  if (statement.memoryGrant?.grantedKb) {
    parts.push(
      `grant ${(statement.memoryGrant.grantedKb / 1024).toFixed(1)}MB`,
    );
  }
  if ((statement.degreeOfParallelism ?? 0) > 1)
    parts.push(`dop ${statement.degreeOfParallelism}`);
  if (statement.compileTimeMs)
    parts.push(`compile ${statement.compileTimeMs}ms`);
  if (!parts.length && !statement.earlyAbortReason) return null;

  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-b pb-2 text-xs text-muted-foreground">
      {parts.map((p) => (
        <span key={p}>{p}</span>
      ))}
      {statement.earlyAbortReason && (
        <span className="text-amber-600">
          early abort: {statement.earlyAbortReason}
        </span>
      )}
    </div>
  );
}

// Each missing index the plan asks for, with the option to create it: the
// create runs as a health fix, so its DROP INDEX is kept as a restore point.
function MissingIndexes({
  indexes,
  renderIndexAction,
}: {
  indexes?: MissingIndex[] | undefined;
  renderIndexAction?: ((index: MissingIndex) => ReactNode) | undefined;
}) {
  if (!indexes?.length) return null;
  return (
    <div className="border-t p-3" data-plan-missing-indexes>
      <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Missing indexes
      </div>
      <ul className="space-y-1">
        {indexes.map((index) => (
          <li
            key={describeMissingIndex(index)}
            className="flex items-start justify-between gap-2"
          >
            <span className="whitespace-pre-wrap font-mono text-xs text-amber-600">
              {describeMissingIndex(index)}
            </span>
            {renderIndexAction?.(index)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlanSection({
  title,
  lines,
  tone,
}: {
  title: string;
  lines?: string[] | undefined;
  tone?: "warn";
}) {
  if (!lines?.length) return null;
  return (
    <div className="border-t p-3">
      <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {title}
      </div>
      <pre
        className={cn(
          "whitespace-pre-wrap font-mono text-xs",
          tone === "warn" && "text-amber-600",
        )}
      >
        {lines.join("\n")}
      </pre>
    </div>
  );
}

interface PlanTreeProps {
  node: PlanOperator;
  depth: number;
}

function PlanTree({ node, depth }: PlanTreeProps) {
  const [open, setOpen] = useState(true);
  const children = node.children ?? [];
  const hasChildren = children.length > 0;
  const indent = { paddingLeft: `${depth * 16}px` };

  return (
    <div>
      <div
        className="flex items-start gap-1.5 rounded px-2 py-1 text-xs hover:bg-accent/40"
        style={indent}
      >
        <button
          type="button"
          className="mt-0.5 text-muted-foreground"
          onClick={() => setOpen((o) => !o)}
          disabled={!hasChildren}
          aria-label={open ? "Collapse" : "Expand"}
        >
          {hasChildren ? (
            <UiChevronRight className={cn("size-3", open && "rotate-90")} />
          ) : (
            <span className="inline-block w-3" />
          )}
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{node.physicalOp}</span>
            {node.logicalOp && node.logicalOp !== node.physicalOp && (
              <span className="text-muted-foreground">({node.logicalOp})</span>
            )}
            {node.object && (
              <span className="font-mono text-blue-500">{node.object}</span>
            )}
            <RowCounts node={node} />
            <OperatorIO node={node} />
            <span className="text-muted-foreground">
              cost≈{node.estimate.subtreeCost.toFixed(4)}
            </span>
          </div>
          <OperatorNotes node={node} />
          {node.predicate && (
            <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
              {node.predicate}
            </div>
          )}
        </div>
      </div>
      {hasChildren && open && (
        <div>
          {children.map((c) => (
            <PlanTree key={c.nodeId} node={c} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

// An actual plan carries both numbers; a wide gap between them is the usual
// sign of stale statistics, so call it out rather than leaving it to be spotted.
function RowCounts({ node }: { node: PlanOperator }) {
  if (!node.actual) {
    return (
      <span className="text-muted-foreground">
        rows≈{formatNum(node.estimate.rows)}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "text-muted-foreground",
        rowsDiverge(node) && "font-medium text-amber-600",
      )}
    >
      rows {formatNum(node.estimate.rows)} est → {formatNum(node.actual.rows)}{" "}
      actual
    </span>
  );
}

// The IO an operator did. This is what identifies the expensive node, and it is
// the reason the plan is parsed server-side rather than in the browser.
function OperatorIO({ node }: { node: PlanOperator }) {
  if (!node.actual) return null;
  const reads = operatorReads(node);
  return (
    <>
      {reads > 0 && (
        <span className="font-medium text-foreground">
          {formatCount(reads)} reads
        </span>
      )}
      <span className="text-muted-foreground">
        {formatCount(node.actual.elapsedMs)}ms
      </span>
    </>
  );
}

// Anything the single row cannot carry: a seek expanding into many scans, LOB
// reads, parallel CPU, and per-operator warnings.
function OperatorNotes({ node }: { node: PlanOperator }) {
  const notes: string[] = [];
  const a = node.actual;
  if (a) {
    if ((a.scans ?? 0) > (a.executions ?? 0) && (a.executions ?? 0) > 0) {
      notes.push(
        `${formatCount(a.scans!)} scans over ${formatCount(a.executions!)} executions`,
      );
    }
    if ((a.lobLogicalReads ?? 0) > 0)
      notes.push(`${formatCount(a.lobLogicalReads!)} LOB reads`);
    if ((a.threads ?? 0) > 1 && a.cpuMs > a.elapsedMs) {
      notes.push(`cpu ${formatCount(a.cpuMs)}ms across ${a.threads} threads`);
    }
  }
  for (const w of node.warnings ?? []) notes.push(describeWarning(w));
  if (!notes.length) return null;
  return (
    <div className="mt-0.5 text-[11px] text-amber-600">{notes.join(" · ")}</div>
  );
}

// Row counts tolerate abbreviation — they are read for magnitude.
function formatNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toFixed(0);
}

// IO counts do not: "64.3k reads" hides the difference between a healthy seek
// and one expanding into thousands of ranges, which is the whole point of
// surfacing them.
function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}
