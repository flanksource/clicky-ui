import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { hashKey, useMutation, useQueryClient } from "@tanstack/react-query";
import type { QueryKey } from "@tanstack/react-query";
import { cn } from "../lib/utils";
import { ElapsedDuration } from "./ElapsedDuration";
import { useTaskRun, useTaskRuns } from "../hooks/use-task-run";
import { useResourceClock } from "../hooks/use-resource-clock";
import { useContainerWiderThan } from "../hooks/use-container-width";
import { BREAKPOINTS } from "../lib/breakpoints";
import { UiTimer } from "../icons";
import type { FilterBarFilter, FilterBarRangeProps } from "../components/FilterBar";
import { Icon } from "./Icon";
import { DataTable, type DataTableColumn } from "./DataTable";
import { splitTagToken } from "./cells/tag-utils";
import {
  formatRelativeTime,
  LAST_24_HOURS,
  parseTimestamp,
  resolveDateMath,
  TIMESTAMP_RANGE_PRESETS,
} from "./cells/timestamp-format";
import { formatTaskDuration } from "./task-run-format";
import { ProgressBar } from "./ProgressBar";
import { TaskProgress } from "./TaskProgress";
import { taskWorkProgress } from "./task-work-progress";
import type { TaskControlAction, TaskRunMeta, TaskSnapshot } from "./TaskSnapshot";
import { resolveTaskSession, type TaskSessionRenderers } from "./TaskSession";
import type { TaskHeaderExtra } from "./TaskHeaderExtras";
import type { TaskExtraTabs } from "./TaskStreamTabs";
import { taskQueryKeys } from "./task-query-keys";
import { taskSegments, taskStatusColor, taskStatusIcon } from "./task-status";
import { TaskPoolSummary, TaskPoolUsage, TaskRunConcurrency } from "./TaskPoolUsage";

// TaskManager filters task runs and expands each row into a live <TaskProgress>.
//
// Requires a react-query QueryClientProvider in the host app (like
// TimeseriesPanel and CacheBrowser): control actions run through useMutation,
// and the listing is mirrored into the query cache so sibling views can read it.

export interface TaskManagerProps {
  /** Base path of the clicky task API, e.g. "/api/v1". */
  basePath?: string;
  /** Restrict the listing to a single kind (also hides the kind filter). */
  kind?: string;
  /** Restrict the listing to runs whose labels contain every key/value pair. */
  labels?: Record<string, string>;
  /** Host-controlled start-time range. Omit for the default last 24 hours. */
  timeRange?: { from: string; to: string };
  /** Pair with timeRange to persist the range in the host's URL. */
  onTimeRangeChange?: FilterBarRangeProps["onApply"];
  pollMs?: number;
  className?: string;
  /** Keep the run columns usable in a narrow panel. */
  compact?: boolean;
  /**
   * Currently-selected (expanded) run id, e.g. driven from the URL. When set,
   * the matching run renders expanded and selection is controlled — otherwise
   * each row manages its own expand/collapse state.
   */
  selectedId?: string;
  /**
   * Called when a run row is toggled: the new selection id, or null when the
   * open row is collapsed. Pair with selectedId for URL-driven deep links.
   */
  onSelectRun?: (id: string | null) => void;
  /**
   * Contributes host-owned output panes to each task, alongside its own
   * stdout/stderr — an agent's session transcript, say.
   */
  extraTabs?: TaskExtraTabs;
  /**
   * Replaces the content beside a task's name in its header row. Returning null
   * for a task falls back to the default metadata chips.
   */
  headerExtra?: TaskHeaderExtra;
  /**
   * Renderers for the session a run or task drives, keyed by session type and
   * layered over the built-in captain renderer.
   */
  sessionRenderers?: TaskSessionRenderers;
  renderRunDetails?: (run: TaskRunMeta, snapshots: TaskSnapshot[]) => ReactNode;
  controlUrl?: (run: TaskRunMeta, action: TaskControlAction) => string | undefined;
  showTaskControls?: (run: TaskRunMeta) => boolean;
  /** Show the worker-pool gauges above the run listing. Default true. */
  showPool?: boolean;
}

type RunTableRow = Record<string, unknown> & {
  id: string;
  name: string;
  kind: string;
  status: string;
  startedAt?: string;
  finishedAt?: string;
  labels?: Record<string, string>;
  run: TaskRunMeta;
};

const progressColumn: DataTableColumn<RunTableRow> = {
  key: "progress", label: "Progress", minWidth: 180, listRole: "meta",
  accessor: (row) => taskWorkProgress(row.run).done,
  // A one-task run's "1/1 done" says nothing its status icon does not.
  listRender: (_, row) => {
    const progress = taskWorkProgress(row.run);
    return progress.total > 1 ? <span className="tabular-nums">{progress.label}</span> : null;
  },
  render: (_, row) => {
    const progress = taskWorkProgress(row.run);
    return (
      <div className="min-w-36 space-y-1">
        <span className="text-xs tabular-nums text-muted-foreground">{progress.label}</span>
        {progress.total > 0 && <ProgressBar segments={taskSegments(progress.counts)} total={progress.total} height="h-1.5" />}
      </div>
    );
  },
};
// In a list the start time is what tells repeated run names apart, so it reads
// as a compact age token (5m, 2h) with the full instant on hover.
const startedColumn: DataTableColumn<RunTableRow> = {
  key: "startedAt", label: "Started", kind: "timestamp", sortable: true, listRole: "meta",
  listRender: (value) => {
    const started = parseTimestamp(value);
    if (!started) return null;
    return (
      <time dateTime={started.toISOString()} title={started.toLocaleString()} className="tabular-nums">
        {formatRelativeTime(started, new Date(), { style: "token" })}
      </time>
    );
  },
};
const durationColumn: DataTableColumn<RunTableRow> = {
  key: "duration", label: "Duration", sortable: true, listRole: "meta",
  accessor: (row) => row.startedAt ? Date.parse(row.finishedAt ?? new Date().toISOString()) - Date.parse(row.startedAt) : null,
  render: (_, row) => (
    <ElapsedDuration
      startedAt={row.startedAt}
      finishedAt={row.finishedAt}
      fallback={<span className="text-muted-foreground">—</span>}
    />
  ),
  listRender: (_, row) => row.startedAt ? (
    <>
      <UiTimer aria-hidden className="size-3 shrink-0" />
      <ElapsedDuration startedAt={row.startedAt} finishedAt={row.finishedAt} format={formatTaskDuration} />
    </>
  ) : null,
};
const statusColumn: DataTableColumn<RunTableRow> = {
  key: "status", label: "Status", sortable: true, listRole: "status",
  render: (_, row) => (
    <span className={cn("inline-flex items-center gap-1.5 capitalize", taskStatusColor(row.status))}>
      <Icon icon={taskStatusIcon(row.status)} {...(row.status === "running" ? { className: "animate-spin" } : {})} />
      {row.status}
    </span>
  ),
  // The list has room for the icon only; the word stays its accessible name.
  listRender: (_, row) => (
    <span role="img" aria-label={row.status} title={row.status} className={cn("inline-flex", taskStatusColor(row.status))}>
      <Icon icon={taskStatusIcon(row.status)} {...(row.status === "running" ? { className: "animate-spin" } : {})} />
    </span>
  ),
};
// A run that drives a session shows its summary line under the run name.
function runNameCell(row: RunTableRow, sessionRenderers: TaskSessionRenderers | undefined, detail?: ReactNode): ReactNode {
  const session = row.run.session;
  return (
    <div className="min-w-0 space-y-0.5">
      <div className="font-medium">{row.name}</div>
      {detail}
      {session && (
        <div className="min-w-0 text-xs">{resolveTaskSession({ session, task: runGroupSnapshot(row.run), renderers: sessionRenderers }).summary}</div>
      )}
    </div>
  );
}

function runGroupSnapshot(run: TaskRunMeta): TaskSnapshot {
  return {
    id: run.id,
    name: run.name,
    type: "group",
    status: run.status,
    groupId: run.id,
    ...(run.kind ? { kind: run.kind } : {}),
    ...(run.startedAt ? { startedAt: run.startedAt } : {}),
    ...(run.finishedAt ? { finishedAt: run.finishedAt } : {}),
    ...(run.session ? { session: run.session } : {}),
  };
}

const runColumns = (sessionRenderers: TaskSessionRenderers | undefined): DataTableColumn<RunTableRow>[] => [
  {
    key: "name", label: "Run", sortable: true, grow: true, minWidth: 220, listRole: "title",
    render: (_, row) => runNameCell(row, sessionRenderers),
  },
  statusColumn,
  durationColumn,
  progressColumn,
  { key: "labels", label: "Labels", kind: "tags", tags: { maxVisible: 2 }, minWidth: 160, listRole: "hidden" },
  startedColumn,
  { key: "finishedAt", label: "Finished", kind: "timestamp", sortable: true, listRole: "hidden" },
];
const compactRunColumns = (sessionRenderers: TaskSessionRenderers | undefined): DataTableColumn<RunTableRow>[] => [
  {
    key: "name", label: "Run", sortable: true, grow: true, minWidth: 220, listRole: "title",
    render: (_, row) => runNameCell(row, sessionRenderers, (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>{applicationLabel(row.kind)}</span>
        <span className={cn("inline-flex items-center gap-1 capitalize", taskStatusColor(row.status))}>
          <Icon icon={taskStatusIcon(row.status)} />{row.status}
        </span>
      </div>
    )),
  },
  progressColumn,
  startedColumn,
];

export function TaskManager({
  basePath,
  kind,
  labels,
  timeRange,
  onTimeRangeChange,
  pollMs,
  className,
  compact,
  selectedId,
  onSelectRun,
  extraTabs,
  headerExtra,
  sessionRenderers,
  renderRunDetails,
  controlUrl,
  showTaskControls,
  showPool = true,
}: TaskManagerProps) {
  const [localTimeRange, setLocalTimeRange] = useState({ from: LAST_24_HOURS.from, to: LAST_24_HOURS.to });
  const { from, to } = timeRange ?? localTimeRange;
  const now = useResourceClock(from.startsWith("now") || to.startsWith("now"));
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const apiBase = basePath ?? "/api/v1";
  const { filters, runs, runsQueryKey, status } = useTaskManagerFilters({ apiBase, kind, labels, pollMs });
  const rows = useMemo<RunTableRow[]>(() => runs.map((run) => ({
    id: run.id,
    name: run.name,
    kind: run.kind || "other",
    status: run.status,
    ...(run.startedAt ? { startedAt: run.startedAt } : {}),
    ...(run.finishedAt ? { finishedAt: run.finishedAt } : {}),
    ...(run.labels ? { labels: run.labels } : {}),
    run,
  })), [runs]);
  const openId = onSelectRun ? selectedId : localSelectedId;
  const visibleRows = useMemo(() => {
    if (!from && !to) return rows;
    const reference = new Date(Math.max(now, Date.now()));
    const lower = from ? resolveDateMath(from, reference)?.getTime() ?? NaN : -Infinity;
    const upper = to ? resolveDateMath(to, reference)?.getTime() ?? NaN : Infinity;
    return rows.filter((row) => {
      if (row.id === openId) return true;
      const started = Date.parse(row.startedAt ?? "");
      return started >= lower && started <= upper;
    });
  }, [from, to, now, openId, rows]);
  const columns = useMemo(
    () => (compact ? compactRunColumns(sessionRenderers) : runColumns(sessionRenderers)),
    [compact, sessionRenderers],
  );

  // Below the phone breakpoint the pool gauges fold into a one-line summary on
  // the toolbar row and the stream status into a dot, so the runs start right
  // under one row of controls.
  const { ref: widthRef, wider: roomy } = useContainerWiderThan(BREAKPOINTS.sm);
  const [poolExpanded, setPoolExpanded] = useState(false);
  const poolPanelId = useId();

  return (
    <div ref={widthRef} className="flex min-h-0 min-w-0 flex-1 flex-col">
      {showPool && roomy && <TaskPoolUsage basePath={apiBase} className="mb-3" />}
      <DataTable
        {...(className ? { className } : {})}
        data={visibleRows}
        columns={columns}
        layout="auto"
        emptyMessage="No background tasks."
        externalFilters={filters}
        {...(showPool && !roomy && poolExpanded
          ? { toolbarPanel: <TaskPoolUsage id={poolPanelId} basePath={apiBase} className="mb-2" /> }
          : {})}
        externalTimeRange={{
          from,
          to,
          onApply: onTimeRangeChange ?? ((from, to) => setLocalTimeRange({ from, to })),
          presets: TIMESTAMP_RANGE_PRESETS,
          timeEnabled: true,
        }}
        filterBarProps={roomy ? {
          trailing: <span className="text-xs text-muted-foreground">{status}</span>,
        } : {
          ...(showPool ? {
            children: (
              <TaskPoolSummary
                basePath={apiBase}
                expanded={poolExpanded}
                onExpandedChange={setPoolExpanded}
                controls={poolPanelId}
                // Absorbs the row's shortfall so Filters, the range and ⋮ keep their size.
                className="-ml-1.5 shrink-[100]"
              />
            ),
          } : {}),
          trailing: <StreamStatusDot status={status} />,
        }}
        getRowId={(row) => row.id}
        defaultSort={{ key: "startedAt", dir: "desc" }}
        expandedRowIds={openId ? [openId] : []}
        onExpandedRowIdsChange={(ids) => {
          const next = ids.find((id) => id !== openId) ?? null;
          if (onSelectRun) onSelectRun(next);
          else setLocalSelectedId(next);
        }}
        renderExpandedRow={(row) => (
          <ExpandedRun
            run={row.run}
            basePath={basePath}
            pollMs={pollMs}
            runsQueryKey={runsQueryKey}
            extraTabs={extraTabs}
            headerExtra={headerExtra}
            sessionRenderers={sessionRenderers}
            renderRunDetails={renderRunDetails}
            controlUrl={controlUrl}
            showTaskControls={showTaskControls}
          />
        )}
      />
    </div>
  );
}

function useTaskManagerFilters({
  apiBase, kind, labels, pollMs,
}: {
  apiBase: string;
  kind: TaskManagerProps["kind"];
  labels: TaskManagerProps["labels"];
  pollMs: TaskManagerProps["pollMs"];
}) {
  const [kindFilter, setKindFilter] = useState<string>(kind ?? "");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [labelFilter, setLabelFilter] = useState("");
  const [filterOptions, setFilterOptions] = useState({ kinds: [] as string[], labels: [] as string[] });
  const queryClient = useQueryClient();
  const activeKind = kind ?? (kindFilter || undefined);
  const activeLabels = useMemo(() => {
    if (!labelFilter) return labels;
    const selected = splitTagToken(labelFilter);
    return { ...labels, [selected.key]: selected.value };
  }, [labels, labelFilter]);
  const { runs, runsKey, status } = useTaskRuns({
    basePath: apiBase,
    kind: activeKind,
    labels: activeLabels,
    status: statusFilter || undefined,
    pollMs,
  });
  const runsQueryKey = useMemo(
    () => taskQueryKeys.runs({
      basePath: apiBase,
      kind: activeKind,
      status: statusFilter || undefined,
      labels: activeLabels,
    }),
    [activeKind, apiBase, activeLabels, statusFilter],
  );

  // Changing a filter re-subscribes the transport but leaves the previous
  // listing on screen until the next SSE/poll frame. Publishing that listing
  // under the new key would hand cache consumers rows that do not match their
  // filters, so mirror only once the delivered listing's own key agrees.
  useEffect(() => {
    if (!runsKey || hashKey(runsKey) !== hashKey(runsQueryKey)) return;
    queryClient.setQueryData(runsQueryKey, runs);
  }, [queryClient, runs, runsKey, runsQueryKey]);

  useEffect(() => {
    setFilterOptions((previous) => {
      const kinds = [...new Set([...previous.kinds, ...runs.flatMap((run) => run.kind ? [run.kind] : [])])].sort();
      const labels = [...new Set([...previous.labels, ...runs.flatMap((run) => Object.entries(run.labels ?? {}).map(([key, value]) => `${key}=${value}`))])].sort();
      if (kinds.length === previous.kinds.length && labels.length === previous.labels.length) return previous;
      return { kinds, labels };
    });
  }, [runs]);
  const filters: FilterBarFilter[] = [
    ...(!kind ? [{ key: "kind", kind: "enum" as const, label: "Kind", placeholder: "All kinds", value: kindFilter, options: filterOptions.kinds.map((value) => ({ value, label: applicationLabel(value) })), onChange: setKindFilter }] : []),
    { key: "status", kind: "enum", label: "Status", placeholder: "Any status", value: statusFilter, options: [
      { value: "running", label: "Running" },
      { value: "pending", label: "Pending" },
      { value: "success", label: "Success" },
      { value: "failed", label: "Failed" },
      { value: "warning", label: "Warning" },
      { value: "canceled", label: "Canceled" },
    ], onChange: setStatusFilter },
    { key: "labels", kind: "enum", label: "Labels", placeholder: "Any label", value: labelFilter,
      options: filterOptions.labels.filter((token) => !(splitTagToken(token).key in (labels ?? {}))).map((value) => ({ value })),
      onChange: setLabelFilter },
  ];

  return { filters, runs, runsQueryKey, status };
}

function streamStatusColor(status: string): string {
  if (status === "connected" || status === "polling" || status === "complete") return "bg-emerald-500";
  if (status === "connecting" || status === "idle") return "bg-amber-500";
  return "bg-rose-500";
}

/** The run listing's transport state as a dot; the word is its name and tooltip. */
function StreamStatusDot({ status }: { status: string }) {
  const label = `Task stream: ${status}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn("mx-1 inline-block size-2 shrink-0 rounded-full", streamStatusColor(status))}
    />
  );
}

function applicationLabel(kind: string): string {
  const names: Record<string, string> = {
    makerprint: "MakerPrint",
    openscad: "OpenSCAD",
    orca: "Orca",
    snapmaker: "Snapmaker",
    other: "Other",
  };
  return names[kind] ?? kind;
}

function ExpandedRun({
  run,
  basePath,
  pollMs,
  runsQueryKey,
  extraTabs,
  headerExtra,
  sessionRenderers,
  renderRunDetails,
  controlUrl,
  showTaskControls,
}: {
  run: TaskRunMeta;
  basePath: string | undefined;
  pollMs: number | undefined;
  runsQueryKey: QueryKey;
  extraTabs: TaskExtraTabs | undefined;
  headerExtra: TaskHeaderExtra | undefined;
  sessionRenderers: TaskSessionRenderers | undefined;
  renderRunDetails: TaskManagerProps["renderRunDetails"];
  controlUrl: TaskManagerProps["controlUrl"];
  showTaskControls: TaskManagerProps["showTaskControls"];
}) {
  const runId = run.id;
  const { snapshots, status, sessionFeed } = useTaskRun({ id: runId, basePath, pollMs });
  const apiBase = basePath ?? "/api/v1";
  const queryClient = useQueryClient();
  const pendingControls = useRef(new Map<string, Promise<void>>());
  const cachedSnapshots = useRef<TaskSnapshot[] | undefined>(undefined);
  const runQueryKey = useMemo(
    () => taskQueryKeys.run({ basePath: apiBase, runId }),
    [apiBase, runId],
  );
  const controlMutation = useMutation({
    mutationKey: taskQueryKeys.control({ basePath: apiBase, runId }),
    mutationFn: postTaskControl,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: runsQueryKey, exact: true, refetchType: "none" }),
        queryClient.invalidateQueries({ queryKey: runQueryKey, exact: true, refetchType: "none" }),
      ]);
    },
  });

  useEffect(() => {
    const previous = cachedSnapshots.current;
    if (previous?.length === snapshots.length && previous.every((snapshot, index) => snapshot === snapshots[index])) {
      return;
    }
    cachedSnapshots.current = snapshots;
    queryClient.setQueryData(runQueryKey, snapshots);
  }, [queryClient, runQueryKey, snapshots]);

  const mutateControl = useCallback((request: TaskControlRequest) => {
    const key = `${request.url}:${request.action}`;
    const pending = pendingControls.current.get(key);
    if (pending) return pending;
    controlMutation.reset();
    const mutation = controlMutation.mutateAsync(request).finally(() => {
      if (pendingControls.current.get(key) === mutation) pendingControls.current.delete(key);
    });
    pendingControls.current.set(key, mutation);
    return mutation;
  }, [controlMutation.mutateAsync, controlMutation.reset]);
  const control = (action: TaskControlAction, group: TaskSnapshot) =>
    mutateControl({
      url: controlUrl?.(run, action) ?? `${apiBase}/tasks/${encodeURIComponent(runId)}/control`,
      action,
      target: group,
    });
  const controlTask = (action: TaskControlAction, task: TaskSnapshot) =>
    mutateControl({
      url: controlUrl?.(run, action) ?? `${apiBase}/tasks/${encodeURIComponent(runId)}/tasks/${encodeURIComponent(task.id)}/control`,
      action,
      target: task,
    });
  const progress = taskWorkProgress(run);
  return (
    <div className="space-y-3 bg-muted/20 px-4 py-4">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <span>{progress.completed} completed</span>
        <span>{progress.running} running</span>
        <span>{progress.failed} failed</span>
        <span>{progress.counts.pending + progress.unstarted} waiting</span>
        {Object.entries(run.labels ?? {}).map(([key, value]) => (
          <span key={key} className="font-mono">{key}={value}</span>
        ))}
      </div>
      <TaskRunConcurrency basePath={apiBase} runId={runId} />
      {renderRunDetails?.(run, snapshots)}
      <TaskProgress
        snapshots={snapshots}
        compact
        connectionStatus={status}
        initialShowAllTasks
        onControl={control}
        isSharedControl={(action) => controlUrl?.(run, action) != null}
        {...(showTaskControls?.(run) !== false ? { onTaskControl: controlTask } : {})}
        metricsBaseUrl={`${apiBase}/tasks/metrics/`}
        {...(extraTabs ? { extraTabs } : {})}
        {...(headerExtra ? { headerExtra } : {})}
        {...(sessionRenderers ? { sessionRenderers } : {})}
        {...(sessionFeed ? { sessionFeed } : {})}
      />
    </div>
  );
}

interface TaskControlRequest {
  url: string;
  action: TaskControlAction;
  target: TaskSnapshot;
}

async function postTaskControl({ url, action, target }: TaskControlRequest) {
  const context = `Failed to ${action} ${target.type} "${target.name}"`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
  } catch (cause) {
    throw new Error(`${context}: ${cause instanceof Error ? cause.message : "request failed"}`, { cause });
  }
  if (!response.ok) {
    const detail = (await response.text()).trim() || `HTTP ${response.status}`;
    throw new Error(`${context}: ${detail}`);
  }
}
