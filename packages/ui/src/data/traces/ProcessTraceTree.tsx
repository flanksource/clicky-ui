import { useMemo } from "react";
import { Button } from "../../components/button";
import { UiDebug, UiLoader, UiRefresh, UiServerProcess } from "../../icons";
import { formatDuration } from "../../lib/format";
import { cn } from "../../lib/utils";
import { processLabel, processStateColor, processStateIcon } from "../diagnostics/utils";
import { Icon } from "../Icon";
import { Tree } from "../Tree";
import {
  buildProcessForest,
  cpuSeriesByKey,
  distinctCommands,
  flattenForest,
  formatCpuPercent,
  formatRss,
  processLifetimeMs,
  pruneExitedProcesses,
  type ProcessTreeNode,
} from "./process-tree";
import { Sparkline } from "./Sparkline";
import { ProcessUsageBars } from "./ProcessUsageBars";
import type { ProcessNodeRow, ProcessSampleRow } from "./types";

/** Roots and their direct children start open; deeper levels open on demand or to reveal the selection. */
const OPEN_DEPTH = 2;

export type ProcessTraceTreeProps = {
  /** `process_tree` trace records, one per process. */
  nodes: ProcessNodeRow[];
  /** `process_samples` records; a process with at least two shows a CPU sparkline. */
  samples?: ProcessSampleRow[];
  /** Called with the `key` of the clicked process. */
  onSelect: (key: string) => void;
  /** `key` of the selected process. */
  selectedKey?: string | null;
  /** Shown when there are no processes. */
  emptyLabel?: string;
  /** Classes applied to the tree root. */
  className?: string;
  /**
   * Tri-state expand-all: true opens every process, false closes them, null
   * restores the default depth. Without `onExpandAllChange` the host owns the
   * state and the tree's own Expand / Collapse buttons are hidden.
   */
  expandAll?: boolean | null;
  /** Called when the tree's Expand all / Collapse all buttons change the state. */
  onExpandAllChange?: (next: boolean | null) => void;
  /** Drop exited processes, keeping an exited one only while a live descendant hangs off it. */
  hideExited?: boolean;
  /** Called with the checkbox state; providing it shows the "N processes / Hide exited" toolbar. */
  onHideExitedChange?: (hide: boolean) => void;
  /** No trace has arrived yet: with no processes, show a waiting spinner instead of the empty label. */
  loading?: boolean;
  /** A load failure, shown as a banner above the tree. */
  error?: string;
  /** Show compact CPU/RAM bars alongside the row's command, status and sparkline. */
  showUsageBars?: boolean;
  /**
   * For trees with many processes of one executable: show each command from
   * where it differs from the others (the full one stays in the title), and on
   * its own line while the tree is narrow.
   */
  distinguishCommands?: boolean;
  /** Older samples are still being read: a quiet note beside the process count. */
  loadingHistory?: boolean;
  /** Offers a Retry button with the error. */
  onRetry?: () => void;
};

/** Why a trace could not be read, with the retry when there is one. */
export function ProcessTraceFailure({ error, onRetry }: { error: string; onRetry?: (() => void) | undefined }) {
  return (
    <div className="flex items-start justify-between gap-2 px-3 py-2">
      <div className="min-w-0 whitespace-pre-wrap text-xs text-red-700 dark:text-red-400" role="alert">
        {error}
      </div>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <Icon icon={UiRefresh} className="mr-1" />
          Retry
        </Button>
      )}
    </div>
  );
}

/** The tree is controlled by a host that owns the expand-all buttons, so the tree never changes it. */
const hostOwnedExpandAll = () => {};

type ProcessRowProps = {
  node: ProcessTreeNode;
  selected: boolean;
  series: number[] | undefined;
  showUsageBars: boolean;
  memoryPercent: number | undefined;
  command: string;
  wrapCommand: boolean;
};

function ProcessRow({ node, selected, series, showUsageBars, memoryPercent, command, wrapCommand }: ProcessRowProps) {
  const { row, exited } = node;
  // With `wrapCommand` the tree's own width lays the row out; the usage bars' viewport rules would override it.
  const wrapOnViewport = showUsageBars && !wrapCommand;
  return (
    <div
      data-process-key={row.key}
      {...(exited ? { "data-exited": "true" } : {})}
      className={cn("flex min-w-0 flex-1 items-center gap-1.5", wrapOnViewport && "flex-wrap sm:flex-nowrap", wrapCommand && "flex-wrap @3xl/process-tree:flex-nowrap", exited && "opacity-60")}
      title={row.command}
    >
      <Icon
        icon={row.isRoot ? UiServerProcess : UiDebug}
        className={row.isRoot ? "text-base text-blue-600" : "text-base text-muted-foreground"}
      />
      <span className={cn("truncate", selected ? "font-semibold text-primary" : "font-medium text-foreground")}>
        {processLabel({ pid: row.pid, name: row.name, command: row.command })}
      </span>
      <span className="shrink-0 text-xs text-muted-foreground">pid {row.pid}</span>
      <span className={cn("min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground", wrapOnViewport && "order-last basis-full sm:order-none sm:basis-auto",wrapCommand && "order-last basis-full @3xl/process-tree:order-none @3xl/process-tree:basis-0")} title={row.command} data-process-command="">
        {command}
      </span>
      {series ? <Sparkline values={series} label={`CPU % over ${series.length} samples`} /> : null}
      <span className={cn("inline-flex shrink-0 items-center gap-1 text-xs", processStateColor(row.status))}>
        <Icon icon={processStateIcon(row.status)} />
        {row.status}
      </span>
      {showUsageBars ? <ProcessUsageBars row={row} memoryPercent={memoryPercent} /> : exited ? (
        <>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground" title="Lifetime">
            {formatDuration(processLifetimeMs(row))}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground" title="Peak CPU">
            {`peak ${formatCpuPercent(row.peakCpuPercent)}`}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground" title="Peak RSS">
            {`peak ${formatRss(row.peakRssBytes)}`}
          </span>
        </>
      ) : (
        <>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground" title={`Peak ${formatCpuPercent(row.peakCpuPercent)}`}>
            {formatCpuPercent(row.cpuPercent)}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground" title={`Peak ${formatRss(row.peakRssBytes)}`}>
            {formatRss(row.rssBytes)}
          </span>
        </>
      )}
    </div>
  );
}

/**
 * The process tree of a `process_tree` trace: a forest keyed by `key` /
 * `parentKey`, where a process whose parent was never recorded is a root.
 * Each row shows the process, its truncated command, state and usage; exited
 * processes are dimmed and show their lifetime and peak usage. It is built on
 * the same `Tree` primitive and process helpers as `DiagnosticsTree`, which
 * cannot take a forest, key selection or exit information.
 */
export function ProcessTraceTree({
  nodes,
  samples,
  onSelect,
  selectedKey,
  emptyLabel = "No processes recorded",
  className,
  expandAll,
  onExpandAllChange,
  hideExited = false,
  onHideExitedChange,
  loading = false,
  error,
  showUsageBars = false,
  distinguishCommands = false,
  loadingHistory = false,
  onRetry,
}: ProcessTraceTreeProps) {
  const full = useMemo(() => buildProcessForest(nodes), [nodes]);
  const commands = useMemo(() => (distinguishCommands ? distinctCommands(nodes) : undefined), [nodes, distinguishCommands]);
  const roots = useMemo(() => (hideExited ? pruneExitedProcesses(full) : full), [full, hideExited]);
  const series = useMemo(() => cpuSeriesByKey(samples ?? []), [samples]);
  const latestSamples = useMemo(() => {
    const latest = new Map<string, ProcessSampleRow>();
    for (const sample of samples ?? []) {
      if (!latest.has(sample.key) || latest.get(sample.key)!.tick < sample.tick) latest.set(sample.key, sample);
    }
    return latest;
  }, [samples]);
  const selected = useMemo(
    () => (selectedKey ? (flattenForest(roots).find((node) => node.row.key === selectedKey) ?? null) : null),
    [roots, selectedKey],
  );

  const empty =
    nodes.length === 0 ? (
      error ? null : loading ? (
        <div className="p-density-6 text-center text-sm text-muted-foreground" role="status">
          <Icon icon={UiLoader} className="animate-spin text-3xl text-blue-500" />
          <p className="mt-2">Waiting for process trace…</p>
        </div>
      ) : (
        <div className="p-density-6 text-center text-sm text-muted-foreground">{emptyLabel}</div>
      )
    ) : (
      <div className="p-density-6 text-center text-sm text-muted-foreground">Every process has exited</div>
    );

  const hostOwnsExpandAll = expandAll !== undefined && onExpandAllChange === undefined;

  return (
    <div className={cn("flex min-h-0 flex-col", distinguishCommands && "@container/process-tree", className)}>
      {onHideExitedChange && (
        <div
          className="flex items-center justify-between gap-2 border-b border-border bg-background px-3 py-1.5 text-xs text-muted-foreground"
          data-process-toolbar=""
        >
          <span className="min-w-0 truncate">
            {nodes.length} {nodes.length === 1 ? "process" : "processes"}
            {loadingHistory && (
              <span className="ml-2 opacity-70" role="status">
                loading history…
              </span>
            )}
          </span>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={hideExited}
              onChange={(event) => onHideExitedChange(event.target.checked)}
            />
            Hide exited
          </label>
        </div>
      )}
      {error && <ProcessTraceFailure error={error} onRetry={onRetry} />}
      <Tree<ProcessTreeNode>
        roots={roots}
        className="min-h-0 flex-1"
        ariaLabel="Process tree"
        empty={empty}
        showControls={!hostOwnsExpandAll}
        {...(expandAll !== undefined ? { expandAll, onExpandAllChange: onExpandAllChange ?? hostOwnedExpandAll } : {})}
        {...(expandAll === undefined && onExpandAllChange ? { onExpandAllChange } : {})}
        getChildren={(node) => node.children}
        getKey={(node) => node.row.key}
        getSearchText={(node) => `${node.row.name} ${node.row.command} ${node.row.pid}`}
        selected={selected}
        revealSelected
        defaultOpen={(_node, depth) => depth < OPEN_DEPTH}
        onSelect={(node) => onSelect(node.row.key)}
        renderRow={({ node, selected: isSelected }) => (
          <ProcessRow
            node={node}
            selected={isSelected}
            series={series.get(node.row.key)}
            showUsageBars={showUsageBars}
            memoryPercent={latestSamples.get(node.row.key)?.memoryPercent}
            command={commands?.get(node.row.key) ?? node.row.command}
            wrapCommand={distinguishCommands}
          />
        )}
        rowClass={(_node, isSelected) =>
          isSelected ? "bg-primary/10 border-l-2 border-primary" : "hover:bg-accent"
        }
      />
    </div>
  );
}
