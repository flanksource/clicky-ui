import { useId, useState, type ReactNode } from "react";
import { CopyButton } from "../components/CopyButton";
import { formatBytes, formatBytesPerSecond } from "../lib/format";
import { cn } from "../lib/utils";
import { ElapsedDuration } from "./ElapsedDuration";
import { Icon } from "./Icon";
import { ProgressBar } from "./ProgressBar";
import { TaskControls } from "./TaskControls";
import { TaskExecDetailsView } from "./TaskExecDetails";
import { TaskMetadataChips, type TaskHeaderExtra } from "./TaskHeaderExtras";
import { TaskProcessDetailsView } from "./TaskProcessDetails";
import { TaskPrompts } from "./TaskPrompts";
import { resolveTaskSession, type TaskSessionRenderers } from "./TaskSession";
import type { TaskControlAction, TaskSnapshot } from "./TaskSnapshot";
import { TaskStreamTabs, type TaskExtraTabs } from "./TaskStreamTabs";
import { taskMarkdown } from "./task-copy";
import { isTaskExecDetails } from "./task-exec-details";
import { isTaskProcessDetails } from "./task-process-details";
import type { TaskSessionFeed } from "./task-session-feed";
import { logLevelColor, taskStatusColor, taskStatusIcon } from "./task-status";

export interface TaskRowOptions {
  /** Tighter spacing for embedding in a panel. */
  compact?: boolean;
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

type TaskRowProps = TaskRowOptions & {
  task: TaskSnapshot;
  group: TaskSnapshot;
  promptBasePath: string;
};

function taskRowOutput({
  task,
  group,
  sessionRenderers,
  sessionFeed,
  extraTabs,
}: TaskRowProps) {
  const logs = task.logs ?? [];
  const session = task.session ?? group.session;
  const sessionView = session
    ? resolveTaskSession({
        session,
        task,
        renderers: sessionRenderers,
        feed: sessionFeed,
      })
    : undefined;
  const sessionTab = sessionView?.tab;
  const tabs = extraTabs?.(task, group) ?? [];
  const execDetails = isTaskExecDetails(task.details)
    ? task.details
    : undefined;
  const processDetails = isTaskProcessDetails(task.details)
    ? task.details
    : undefined;
  const count =
    logs.length +
    Number(Boolean(task.stdout)) +
    Number(Boolean(task.stderr)) +
    Number(Boolean(sessionTab)) +
    Number(Boolean(execDetails || processDetails));

  return {
    logs,
    execDetails,
    processDetails,
    sessionView,
    tabs: sessionTab ? [sessionTab, ...tabs] : tabs,
    count,
    expandable: count > 0 || tabs.length > 0,
  };
}

export function TaskRow(props: TaskRowProps) {
  const {
    task,
    group,
    compact,
    headerExtra,
    promptBasePath,
    metricsBaseUrl,
    connectionStatus,
  } = props;
  const [expanded, setExpanded] = useState(false);
  const outputId = useId();
  const output = taskRowOutput(props);

  return (
    <div
      className={cn(
        "group flex items-start border-b last:border-0",
        compact ? "gap-2 py-1" : "gap-3 py-2",
        output.expandable && "-mx-1 rounded px-1 hover:bg-muted/50",
      )}
    >
      <Icon
        icon={taskStatusIcon(task.status)}
        className={cn(
          taskStatusColor(task.status),
          "mt-0.5",
          compact ? "text-base" : "text-lg",
          task.status === "running" && "animate-spin",
        )}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <TaskRowLabel
            task={task}
            count={output.expandable ? output.count : undefined}
            expanded={expanded}
            outputId={outputId}
            onToggle={() => setExpanded((value) => !value)}
          />
          {headerExtra?.(task, group) ?? <TaskMetadataChips task={task} />}
          <TaskRowActions {...props} />
        </div>
        <TaskRowProgress task={task}>
          {output.sessionView && (
            <div className="mt-0.5 min-w-0">{output.sessionView.summary}</div>
          )}
        </TaskRowProgress>
        {!!task.prompts?.length && (
          <TaskPrompts prompts={task.prompts} basePath={promptBasePath} />
        )}
        {output.expandable && (
          <div id={outputId} hidden={!expanded}>
            {expanded && (
              <TaskRowOutput
                task={task}
                output={output}
                {...(metricsBaseUrl ? { metricsBaseUrl } : {})}
                {...(connectionStatus ? { connectionStatus } : {})}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TaskRowLabel({
  task,
  count,
  expanded,
  outputId,
  onToggle,
}: {
  task: TaskSnapshot;
  count: number | undefined;
  expanded: boolean;
  outputId: string;
  onToggle: () => void;
}) {
  const className =
    "flex min-w-0 flex-1 items-center gap-1.5 text-sm font-medium";
  const warning = task.error
    ? undefined
    : task.logs?.filter((log) => log.level === "warn").at(-1);
  const label = (
    <>
      <span className="shrink-0 whitespace-nowrap">{task.name}</span>
      {task.error && (
        <span className="min-w-0 flex-1 truncate text-xs font-normal text-red-500">
          {task.error}
        </span>
      )}
      {warning && (
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-xs font-normal",
            logLevelColor("warn"),
          )}
        >
          {warning.message}
        </span>
      )}
      {count !== undefined && (
        <span className="inline-flex shrink-0 items-center rounded-full bg-muted px-1.5 text-[10px] font-medium text-muted-foreground">
          {count}
        </span>
      )}
    </>
  );
  if (count === undefined) return <span className={className}>{label}</span>;
  return (
    <button
      type="button"
      className={cn(
        className,
        "cursor-pointer rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
      )}
      aria-expanded={expanded}
      aria-controls={outputId}
      onClick={onToggle}
    >
      {label}
    </button>
  );
}

function TaskRowActions({
  task,
  group,
  onTaskControl,
}: Pick<TaskRowProps, "task" | "group" | "onTaskControl">) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <ElapsedDuration
        startedAt={task.startedAt}
        finishedAt={task.finishedAt}
        className="text-xs text-muted-foreground"
      />
      <CopyButton
        value={() =>
          taskMarkdown(task, {
            group,
            page: { title: document.title, url: window.location.href },
          })
        }
        label={`Copy ${task.name}`}
        className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
        iconClassName="text-xs"
      />
      {onTaskControl && (
        <TaskControls
          target={task}
          labelSuffix={task.name}
          onControl={(action) => onTaskControl(action, task, group)}
        />
      )}
    </div>
  );
}

function TaskRowProgress({
  task,
  children,
}: {
  task: TaskSnapshot;
  children: ReactNode;
}) {
  const { description, progressMetrics } = task;
  const done = task.progress ?? 0;
  const total = task.maxValue ?? 0;
  const hasProgress = typeof total === "number" && total > 0;
  const pct = hasProgress
    ? Math.min(done < total ? 99 : 100, Math.round((done / total) * 100))
    : 0;
  const unit = progressMetrics?.unit ? ` ${progressMetrics.unit}` : "";

  return (
    <>
      {(description || hasProgress) && (
        <div className="mt-0.5 flex flex-wrap items-center gap-2">
          {description && (
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {description}
            </span>
          )}
          {hasProgress && (
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {done}/{total}
              {unit} · {pct}%
            </span>
          )}
        </div>
      )}
      {children}
      {progressMetrics && (
        <TaskRowMetrics
          metrics={progressMetrics}
          done={done}
          hasProgress={hasProgress}
        />
      )}
      {hasProgress && task.status === "running" && (
        <div className="mt-1">
          <ProgressBar
            segments={[{ count: done, color: "bg-blue-500", label: "done" }]}
            total={total}
            height="h-1"
          />
        </div>
      )}
    </>
  );
}

function TaskRowMetrics({
  metrics,
  done,
  hasProgress,
}: {
  metrics: NonNullable<TaskSnapshot["progressMetrics"]>;
  done: number;
  hasProgress: boolean;
}) {
  return (
    <div className="text-xs tabular-nums text-muted-foreground">
      {!hasProgress && metrics.unit && `${done} ${metrics.unit} · `}
      {(metrics.bytes ?? 0) > 0 && formatBytes(metrics.bytes)}
      {(metrics.bytesPerSecond ?? 0) > 0 &&
        ` · ${formatBytesPerSecond(metrics.bytesPerSecond)}`}
    </div>
  );
}

function TaskRowOutput({
  task,
  output,
  ...metrics
}: Pick<TaskRowOptions, "metricsBaseUrl" | "connectionStatus"> & {
  task: TaskSnapshot;
  output: ReturnType<typeof taskRowOutput>;
}) {
  const { execDetails, processDetails, logs, tabs } = output;
  return (
    <>
      {execDetails && <TaskExecDetailsView details={execDetails} />}
      {processDetails && (
        <TaskProcessDetailsView details={processDetails} {...metrics} />
      )}
      {logs.length > 0 && (
        <div className="mt-1 ml-1 max-h-48 space-y-0.5 overflow-y-auto border-l-2 pl-2">
          {logs.map((log) => (
            <div
              key={log.seq}
              className={cn("text-xs", logLevelColor(log.level))}
            >
              <span className="mr-1 font-mono text-muted-foreground">
                {log.level.substring(0, 3)}
              </span>
              {log.message}
            </div>
          ))}
        </div>
      )}
      <TaskStreamTabs task={task} extraTabs={tabs} />
    </>
  );
}
