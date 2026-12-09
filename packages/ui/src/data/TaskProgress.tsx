import { taskWorkProgress } from "./task-work-progress";
import { useState, type ReactNode } from "react";
import { taskGroupTree, type TaskGroupNode } from "./task-group-tree";
import { Button } from "../components/button";
import { CopyButton } from "../components/CopyButton";
import { SplitButton } from "../components/SplitButton";
import { useCopyFlash } from "../components/clipboard";
import {
  UiCheck,
  UiCopy,
  UiJson,
  UiPlay,
  UiRefresh,
  UiRestart,
  UiStop,
  UiWarningTriangle,
} from "../icons";
import { cn } from "../lib/utils";
import { formatBytes, formatBytesPerSecond } from "../lib/format";
import type { DropdownMenuItem } from "../overlay/DropdownMenu";
import { Icon } from "./Icon";
import { ElapsedDuration } from "./ElapsedDuration";
import { ProgressBar } from "./ProgressBar";
import { TaskProcessDetailsView } from "./TaskProcessDetails";
import { TaskExecDetailsView } from "./TaskExecDetails";
import { TaskPrompts } from "./TaskPrompts";
import type { LogEntry, TaskControlAction, TaskSnapshot } from "./TaskSnapshot";
import { type TaskHeaderExtra, TaskMetadataChips } from "./TaskHeaderExtras";
import { type TaskExtraTabs, TaskStreamTabs } from "./TaskStreamTabs";
import { resolveTaskSession, type TaskSessionRenderers } from "./TaskSession";
import type { TaskSessionFeed } from "./task-session-feed";
import {
  isFailedOrWarn,
  taskGroupErrorCount,
  taskGroupErrors,
  taskGroupJson,
  taskGroupMarkdown,
  taskMarkdown,
} from "./task-copy";
import { isTaskExecDetails } from "./task-exec-details";
import { isTaskProcessDetails } from "./task-process-details";
import {
  bucketTasks,
  logLevelColor,
  taskSegments,
  taskStatusBg,
  taskStatusColor,
  taskStatusIcon,
} from "./task-status";

// TaskProgress renders one or more clicky task runs (groups) and their child
// tasks: a segmented progress bar per group plus collapsible per-task rows with
// status icon, duration, error, and expandable logs. Presentational only —
// callers feed it snapshots from useTaskRun (SSE) or any other source.

const MAX_COMPLETED = 5;
const MAX_PENDING = 3;
const DEFAULT_PROMPT_BASE = "/api/todos";

export interface TaskProgressProps {
  snapshots: TaskSnapshot[];
  title?: string;
  /** Tighter spacing for embedding in a panel. */
  compact?: boolean;
  /** Show every child task when the group first opens. */
  initialShowAllTasks?: boolean;
  className?: string;
  onControl?: (
    action: TaskControlAction,
    group: TaskSnapshot,
  ) => void | Promise<void>;
  onTaskControl?: (
    action: TaskControlAction,
    task: TaskSnapshot,
    group: TaskSnapshot,
  ) => void | Promise<void>;
  metricsBaseUrl?: string;
  connectionStatus?: string;
  /**
   * Contributes host-owned output panes alongside a task's own stdout/stderr —
   * an agent's session transcript, say, which this module has no way to fetch.
   */
  extraTabs?: TaskExtraTabs;
  /**
   * Replaces the content beside a task's name in its header row. Returning null
   * for a task falls back to the default, which chips the scalar values of its
   * process metadata.
   */
  headerExtra?: TaskHeaderExtra;
  /** Base path the prompt API is mounted under; a task's pending prompts are answered there. */
  promptBasePath?: string;
  /**
   * Renderers for the session a task drives (`TaskSnapshot.session`), keyed by
   * session type and layered over the built-in captain renderer. A type with no
   * renderer shows as a `type · id` chip.
   */
  sessionRenderers?: TaskSessionRenderers;
  /**
   * The live changes of the sessions the tasks drive, from the task stream
   * they came from (`useTaskRun(...).sessionFeed`). Without it an expanded
   * session is read once and not followed.
   */
  sessionFeed?: TaskSessionFeed;
}

export function TaskProgress({
  snapshots,
  title,
  compact,
  initialShowAllTasks,
  className,
  onControl,
  onTaskControl,
  metricsBaseUrl,
  connectionStatus,
  extraTabs,
  headerExtra,
  promptBasePath = DEFAULT_PROMPT_BASE,
  sessionRenderers,
  sessionFeed,
}: TaskProgressProps) {
  const groups = taskGroupTree(snapshots);

  if (groups.length === 0) {
    return (
      <div className={cn("text-sm text-muted-foreground", className)}>
        {title ? `${title}: ` : ""}No tasks yet.
      </div>
    );
  }

  const renderGroup = (node: TaskGroupNode): ReactNode => {
    const g = node.group;
    return (
      <TaskGroupCard
        key={g.groupId || g.id}
        group={g}
        tasks={node.tasks}
        allTasks={node.allTasks}
        echoes={node.echoes}
        compact={compact}
        initialShowAllTasks={initialShowAllTasks}
        {...(onControl ? { onControl } : {})}
        {...(onTaskControl ? { onTaskControl } : {})}
        {...(metricsBaseUrl ? { metricsBaseUrl } : {})}
        {...(connectionStatus ? { connectionStatus } : {})}
        {...(extraTabs ? { extraTabs } : {})}
        {...(headerExtra ? { headerExtra } : {})}
        {...(sessionRenderers ? { sessionRenderers } : {})}
        {...(sessionFeed ? { sessionFeed } : {})}
        promptBasePath={promptBasePath}
      >
        {node.children.length > 0 && (
          <div className="mt-2 space-y-2 border-l pl-3">
            {node.children.map(renderGroup)}
          </div>
        )}
      </TaskGroupCard>
    );
  };
  return (
    <div className={cn(compact ? "space-y-2" : "space-y-3", className)}>
      {title && <h2 className="text-sm font-semibold">{title}</h2>}
      {groups.map(renderGroup)}
    </div>
  );
}

function TaskGroupCard({
  group: g,
  tasks,
  allTasks,
  echoes,
  children,
  compact,
  initialShowAllTasks,
  onControl,
  onTaskControl,
  metricsBaseUrl,
  connectionStatus,
  extraTabs,
  headerExtra,
  promptBasePath,
  sessionRenderers,
  sessionFeed,
}: {
  group: TaskSnapshot;
  tasks: TaskSnapshot[];
  allTasks: TaskSnapshot[];
  echoes: number;
  children: ReactNode;
  compact: boolean | undefined;
  initialShowAllTasks: boolean | undefined;
  extraTabs?: TaskExtraTabs;
  headerExtra?: TaskHeaderExtra;
  sessionRenderers?: TaskSessionRenderers;
  sessionFeed?: TaskSessionFeed;
  promptBasePath: string;
  onControl?: (
    action: TaskControlAction,
    group: TaskSnapshot,
  ) => void | Promise<void>;
  onTaskControl?: (
    action: TaskControlAction,
    task: TaskSnapshot,
    group: TaskSnapshot,
  ) => void | Promise<void>;
  metricsBaseUrl?: string;
  connectionStatus?: string;
}) {
  const [showAll, setShowAll] = useState(initialShowAllTasks ?? false);
  const { state: copyState, copy } = useCopyFlash();
  const work = taskWorkProgress(g);
  const total = g.work
    ? work.total
    : g.total === undefined
      ? allTasks.length
      : g.total - echoes;
  const counts = g.work ? work.counts : bucketTasks(allTasks);
  const done = counts.ok + counts.warn + counts.fail + counts.canceled;
  const progress = g.work ? work.label : total > 0 ? `${done}/${total}` : "";

  const running = tasks.filter((t) => t.status === "running");
  const pending = tasks.filter((t) => t.status === "pending");
  const completed = tasks.filter(
    (t) => t.status !== "running" && t.status !== "pending",
  );
  const alwaysShow = completed.filter(isFailedOrWarn);
  const collapsible = completed.filter((t) => !isFailedOrWarn(t));

  const hiddenCompleted = collapsible.length - MAX_COMPLETED;
  const collapseCompleted = !showAll && hiddenCompleted > 0;
  const visibleSuccess = collapseCompleted
    ? collapsible.slice(-MAX_COMPLETED)
    : collapsible;

  const hiddenPending = pending.length - MAX_PENDING;
  const collapsePending = !showAll && hiddenPending > 0;
  const visiblePending = collapsePending
    ? pending.slice(0, MAX_PENDING)
    : pending;

  const isTerminal = g.status !== "running" && g.status !== "pending";

  const copyItems: DropdownMenuItem[] = [
    {
      label: "Copy as JSON",
      icon: UiJson,
      onSelect: () => copy(taskGroupJson(g, allTasks)),
    },
    {
      label: "Copy errors only",
      icon: UiWarningTriangle,
      disabled: taskGroupErrorCount(allTasks) === 0,
      onSelect: () => copy(taskGroupErrors(g, allTasks)),
    },
  ];

  return (
    <div
      role="group"
      aria-label={g.name}
      className={cn("rounded-lg border bg-card", compact ? "p-2" : "p-4")}
    >
      <div
        className={cn(
          "flex items-center justify-between gap-3",
          compact ? "mb-2" : "mb-3",
        )}
      >
        <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
          <Icon
            icon={taskStatusIcon(g.status)}
            className={cn(
              "shrink-0",
              taskStatusColor(g.status),
              g.status === "running" && "animate-spin",
            )}
          />
          <span className="break-words">{g.name}</span>
          {progress && (
            <span className="shrink-0 text-xs text-muted-foreground">
              {progress}
            </span>
          )}
          {g.kind && (
            <span className="shrink-0 rounded-full bg-muted px-1.5 py-0 text-[10px] text-muted-foreground">
              {g.kind}
            </span>
          )}
        </h3>
        <div className="flex shrink-0 items-center gap-1">
          {isTerminal && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs",
                taskStatusColor(g.status),
                taskStatusBg(g.status),
              )}
            >
              {g.status}
            </span>
          )}
          <SplitButton
            label={
              copyState === "copied"
                ? "Copied"
                : copyState === "error"
                  ? "Copy failed"
                  : "Copy"
            }
            icon={copyState === "copied" ? UiCheck : UiCopy}
            variant="ghost"
            size="sm"
            title="More copy options"
            onClick={() => copy(taskGroupMarkdown(g, allTasks))}
            items={copyItems}
          />
          {onControl && <TaskControls target={g} onControl={onControl} />}
        </div>
      </div>

      {total > 0 && (
        <div className={compact ? "mb-2" : "mb-3"}>
          <ProgressBar
            segments={taskSegments(counts)}
            total={total}
            height="h-1.5"
          />
        </div>
      )}

      {isTaskProcessDetails(g.details) && (
        <TaskProcessDetailsView
          details={g.details}
          {...(metricsBaseUrl ? { metricsBaseUrl } : {})}
          {...(connectionStatus ? { connectionStatus } : {})}
        />
      )}

      {!isTaskProcessDetails(g.details) && isTaskExecDetails(g.details) && (
        <TaskExecDetailsView details={g.details} />
      )}

      {hiddenCompleted > 0 || hiddenPending > 0 ? (
        <button
          type="button"
          className={cn(
            "border-b text-xs text-muted-foreground hover:text-foreground",
            compact ? "py-1" : "py-1.5",
          )}
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll
            ? "▲ collapse"
            : `... ${(collapseCompleted ? hiddenCompleted : 0) + (collapsePending ? hiddenPending : 0)} more tasks`}
        </button>
      ) : null}

      {[...visibleSuccess, ...alwaysShow, ...running, ...visiblePending].map(
        (t) => (
          <TaskRow
            key={t.id}
            task={t}
            group={g}
            compact={compact}
            {...(onTaskControl ? { onTaskControl } : {})}
            {...(metricsBaseUrl ? { metricsBaseUrl } : {})}
            {...(connectionStatus ? { connectionStatus } : {})}
            {...(extraTabs ? { extraTabs } : {})}
            {...(headerExtra ? { headerExtra } : {})}
            {...(sessionRenderers ? { sessionRenderers } : {})}
            {...(sessionFeed ? { sessionFeed } : {})}
            promptBasePath={promptBasePath}
          />
        ),
      )}
      {children}
    </div>
  );
}

function TaskRow({
  task: t,
  group,
  compact,
  onTaskControl,
  metricsBaseUrl,
  connectionStatus,
  extraTabs: contributeTabs,
  headerExtra,
  promptBasePath,
  sessionRenderers,
  sessionFeed,
}: {
  task: TaskSnapshot;
  group: TaskSnapshot;
  compact: boolean | undefined;
  metricsBaseUrl?: string;
  connectionStatus?: string;
  extraTabs?: TaskExtraTabs;
  headerExtra?: TaskHeaderExtra;
  sessionRenderers?: TaskSessionRenderers;
  sessionFeed?: TaskSessionFeed;
  promptBasePath: string;
  onTaskControl?: (
    action: TaskControlAction,
    task: TaskSnapshot,
    group: TaskSnapshot,
  ) => void | Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const logs: LogEntry[] = t.logs ?? [];
  const hasLogs = logs.length > 0;
  const session = t.session ?? group.session;
  const sessionView = session
    ? resolveTaskSession({ session, task: t, renderers: sessionRenderers, feed: sessionFeed })
    : undefined;
  const extraTabs = [
    ...(sessionView?.tab ? [sessionView.tab] : []),
    ...(contributeTabs?.(t, group) ?? []),
  ];
  // A host that has nothing to add for this task returns null, and the default
  // metadata chips take over — so enriching one kind of task never costs the
  // rest their header.
  const header = headerExtra?.(t, group) ?? <TaskMetadataChips task={t} />;
  const hasOutput = !!t.stdout || !!t.stderr || extraTabs.length > 0;
  const execDetails = isTaskExecDetails(t.details) ? t.details : undefined;
  const processDetails = isTaskProcessDetails(t.details)
    ? t.details
    : undefined;
  const expandable =
    hasLogs ||
    hasOutput ||
    execDetails !== undefined ||
    processDetails !== undefined;
  // Promote the latest warning message inline so a `warning` row shows its
  // reason without expanding. Suppressed when an error is already shown.
  const latestWarn = t.error
    ? undefined
    : logs.filter((l) => l.level === "warn").at(-1);
  // Bounded per-task progress (e.g. records emitted in a phase): render an x/y
  // count, a percentage, and a thin bar while the task runs.
  const done = t.progress ?? 0;
  const total = t.maxValue ?? 0;
  const hasProgress = typeof total === "number" && total > 0;
  const pct = hasProgress
    ? Math.min(done < total ? 99 : 100, Math.round((done / total) * 100))
    : 0;

  return (
    <div
      className={cn(
        "group flex items-start border-b last:border-0",
        compact ? "gap-2 py-1" : "gap-3 py-2",
        expandable && "-mx-1 cursor-pointer rounded px-1 hover:bg-muted/50",
      )}
      onClick={expandable ? () => setExpanded((v) => !v) : undefined}
    >
      <Icon
        icon={taskStatusIcon(t.status)}
        className={cn(
          taskStatusColor(t.status),
          "mt-0.5",
          compact ? "text-base" : "text-lg",
          t.status === "running" && "animate-spin",
        )}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-medium">
            <span className="shrink-0 whitespace-nowrap">{t.name}</span>
            {t.error && (
              <span className="min-w-0 flex-1 truncate text-xs font-normal text-red-500">
                {t.error}
              </span>
            )}
            {latestWarn && (
              <span
                className={cn(
                  "min-w-0 flex-1 truncate text-xs font-normal",
                  logLevelColor("warn"),
                )}
              >
                {latestWarn.message}
              </span>
            )}
            {expandable && (
              <span className="inline-flex shrink-0 items-center rounded-full bg-muted px-1.5 text-[10px] font-medium text-muted-foreground">
                {logs.length +
                  (t.stdout ? 1 : 0) +
                  (t.stderr ? 1 : 0) +
                  (sessionView?.tab ? 1 : 0) +
                  (execDetails || processDetails ? 1 : 0)}
              </span>
            )}
          </span>
          {header}
          <div className="flex shrink-0 items-center gap-1">
            <ElapsedDuration
              startedAt={t.startedAt}
              finishedAt={t.finishedAt}
              className="text-xs text-muted-foreground"
            />
            <CopyButton
              value={() => taskMarkdown(t)}
              label={`Copy ${t.name}`}
              className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
              iconClassName="text-xs"
            />
            {onTaskControl && (
              <TaskControls
                target={t}
                labelSuffix={t.name}
                stopPropagation
                onControl={(action) => onTaskControl(action, t, group)}
              />
            )}
          </div>
        </div>
        {(t.description || hasProgress) && (
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            {t.description && (
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                {t.description}
              </span>
            )}
            {hasProgress && (
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {done}/{total}{t.progressMetrics?.unit ? ` ${t.progressMetrics.unit}` : ""} · {pct}%
              </span>
            )}
          </div>
        )}
        {sessionView && <div className="mt-0.5 min-w-0">{sessionView.summary}</div>}
        {t.progressMetrics && (
          <div className="text-xs tabular-nums text-muted-foreground">
            {!hasProgress && t.progressMetrics.unit && `${done} ${t.progressMetrics.unit} · `}
            {(t.progressMetrics.bytes ?? 0) > 0 && formatBytes(t.progressMetrics.bytes)}
            {(t.progressMetrics.bytesPerSecond ?? 0) > 0 && ` · ${formatBytesPerSecond(t.progressMetrics.bytesPerSecond)}`}
          </div>
        )}
        {hasProgress && t.status === "running" && (
          <div className="mt-1">
            <ProgressBar
              segments={[{ count: done, color: "bg-blue-500", label: "done" }]}
              total={total}
              height="h-1"
            />
          </div>
        )}
        {t.prompts && t.prompts.length > 0 && (
          <TaskPrompts prompts={t.prompts} basePath={promptBasePath} />
        )}
        {expanded && execDetails && (
          <TaskExecDetailsView details={execDetails} />
        )}
        {expanded && processDetails && (
          <TaskProcessDetailsView
            details={processDetails}
            {...(metricsBaseUrl ? { metricsBaseUrl } : {})}
            {...(connectionStatus ? { connectionStatus } : {})}
          />
        )}
        {expanded && hasLogs && (
          <div className="mt-1 ml-1 max-h-48 space-y-0.5 overflow-y-auto border-l-2 pl-2">
            {logs.map((l) => (
              <div key={l.seq} className={cn("text-xs", logLevelColor(l.level))}>
                <span className="mr-1 font-mono text-muted-foreground">
                  {l.level.substring(0, 3)}
                </span>
                {l.message}
              </div>
            ))}
          </div>
        )}
        {expanded && (
          <TaskStreamTabs
            task={t}
            {...(extraTabs.length > 0 ? { extraTabs } : {})}
          />
        )}
      </div>
    </div>
  );
}

function TaskControls({
  target,
  onControl,
  labelSuffix,
  stopPropagation,
}: {
  target: TaskSnapshot;
  onControl: (
    action: TaskControlAction,
    target: TaskSnapshot,
  ) => void | Promise<void>;
  labelSuffix?: string;
  stopPropagation?: boolean;
}) {
  const [busy, setBusy] = useState<TaskControlAction | null>(null);
  const [error, setError] = useState("");
  const icons: Record<TaskControlAction, typeof UiPlay> = {
    start: UiPlay,
    stop: UiStop,
    restart: UiRestart,
    drain: UiStop,
    retry: UiRefresh,
  };
  const invoke = async (action: TaskControlAction) => {
    setBusy(action);
    setError("");
    try {
      await onControl(action, target);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : `Failed to ${action} task`,
      );
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      {(target.controls ?? []).map((action) => {
        const ControlIcon = icons[action];
        const actionLabel =
          action === "drain"
            ? "Stop after current"
            : action[0]?.toUpperCase() + action.slice(1);
        const label = labelSuffix
          ? `${actionLabel} ${labelSuffix}`
          : actionLabel;
        return (
          <Button
            key={action}
            type="button"
            variant="ghost"
            size="icon"
            aria-label={label}
            title={label}
            disabled={busy !== null}
            onClick={(event) => {
              if (stopPropagation) event.stopPropagation();
              void invoke(action);
            }}
          >
            <ControlIcon />
          </Button>
        );
      })}
      {error && (
        <span role="alert" className="text-xs text-red-600">
          {error}
        </span>
      )}
    </>
  );
}
