import { useState, type ReactNode } from "react";
import { SplitButton } from "../components/SplitButton";
import { useCopyFlash } from "../components/clipboard";
import { UiCheck, UiCopy, UiJson, UiWarningTriangle } from "../icons";
import { cn } from "../lib/utils";
import type { DropdownMenuItem } from "../overlay/DropdownMenu";
import { Icon } from "./Icon";
import { ProgressBar } from "./ProgressBar";
import { TaskControls } from "./TaskControls";
import { TaskExecDetailsView } from "./TaskExecDetails";
import { TaskProcessDetailsView } from "./TaskProcessDetails";
import { TaskRow, type TaskRowOptions } from "./TaskProgress.row";
import type { TaskControlAction, TaskSnapshot } from "./TaskSnapshot";
import {
  isFailedOrWarn,
  taskGroupErrorCount,
  taskGroupErrors,
  taskGroupJson,
  taskGroupMarkdown,
} from "./task-copy";
import { isTaskExecDetails } from "./task-exec-details";
import { taskGroupTree, type TaskGroupNode } from "./task-group-tree";
import { isTaskProcessDetails } from "./task-process-details";
import {
  bucketTasks,
  taskSegments,
  taskStatusBg,
  taskStatusColor,
  taskStatusIcon,
} from "./task-status";
import { taskWorkProgress } from "./task-work-progress";

// TaskProgress renders one or more clicky task runs (groups) and their child
// tasks. Callers feed it snapshots from useTaskRun (SSE) or any other source.
const MAX_COMPLETED = 5;
const MAX_PENDING = 3;
const DEFAULT_PROMPT_BASE = "/api/todos";

export interface TaskProgressProps extends TaskRowOptions {
  snapshots: TaskSnapshot[];
  title?: string;
  /** Show every child task when the group first opens. */
  initialShowAllTasks?: boolean;
  className?: string;
  onControl?: (
    action: TaskControlAction,
    group: TaskSnapshot,
  ) => void | Promise<void>;
  /** Identifies actions for which the group and its only task send the same request. */
  isSharedControl?: (action: TaskControlAction, group: TaskSnapshot, task: TaskSnapshot) => boolean;
  /** Base path the prompt API is mounted under; a task's pending prompts are answered there. */
  promptBasePath?: string;
}

export function TaskProgress({
  snapshots,
  title,
  className,
  promptBasePath = DEFAULT_PROMPT_BASE,
  ...options
}: TaskProgressProps) {
  const groups = taskGroupTree(snapshots);

  if (groups.length === 0) {
    return (
      <div className={cn("text-sm text-muted-foreground", className)}>
        {title ? `${title}: ` : ""}No tasks yet.
      </div>
    );
  }

  const renderGroup = (node: TaskGroupNode): ReactNode => (
    <TaskGroupCard
      key={node.group.groupId || node.group.id}
      node={node}
      promptBasePath={promptBasePath}
      {...options}
    >
      {node.children.length > 0 && (
        <div className="mt-2 space-y-2 border-l pl-3">
          {node.children.map(renderGroup)}
        </div>
      )}
    </TaskGroupCard>
  );
  return (
    <div className={cn(options.compact ? "space-y-2" : "space-y-3", className)}>
      {title && <h2 className="text-sm font-semibold">{title}</h2>}
      {groups.map(renderGroup)}
    </div>
  );
}

type TaskGroupCardProps = TaskRowOptions &
  Pick<TaskProgressProps, "initialShowAllTasks" | "onControl" | "isSharedControl"> & {
    node: TaskGroupNode;
    children: ReactNode;
    promptBasePath: string;
  };

function taskGroupProgress({ group, allTasks, echoes, children }: TaskGroupNode) {
  if (group.work) {
    const { total, counts, label } = taskWorkProgress(group);
    return { total, counts, label, onlyTask: undefined };
  }
  const total =
    group.total === undefined ? allTasks.length : group.total - echoes;
  const counts = bucketTasks(allTasks);
  const done = counts.ok + counts.warn + counts.fail + counts.canceled;
  const onlyTask = total === 1 && allTasks.length === 1 && children.length === 0
    ? allTasks[0]
    : undefined;
  return { total, counts, label: total > 0 ? `${done}/${total}` : "", onlyTask };
}

function TaskGroupCard({
  node,
  children,
  onControl,
  isSharedControl,
  initialShowAllTasks,
  ...rowOptions
}: TaskGroupCardProps) {
  const { group, allTasks, tasks } = node;
  const { compact, metricsBaseUrl, connectionStatus, onTaskControl } =
    rowOptions;
  const { total, counts, label, onlyTask } = taskGroupProgress(node);
  const spacing = compact ? "mb-2" : "mb-3";
  const taskOwnedControls = onlyTask && onTaskControl
    ? (onlyTask.controls ?? []).filter((action) => isSharedControl?.(action, group, onlyTask))
    : [];

  return (
    <div
      role="group"
      aria-label={group.name}
      className={cn("rounded-lg border bg-card", compact ? "p-2" : "p-4")}
    >
      <div className={cn("flex items-center justify-between gap-3", spacing)}>
        <TaskGroupHeading group={group} progress={onlyTask ? "" : label} />
        <div className="flex shrink-0 items-center gap-1">
          <TaskGroupStatus status={group.status} />
          <TaskGroupCopyButton group={group} tasks={allTasks} />
          {onControl && (
            <TaskControls
              target={group}
              onControl={onControl}
              exclude={taskOwnedControls}
            />
          )}
        </div>
      </div>
      {total > 0 && !onlyTask && (
        <div className={spacing}>
          <ProgressBar
            segments={taskSegments(counts)}
            total={total}
            height="h-1.5"
          />
        </div>
      )}
      <TaskGroupDetails
        details={group.details}
        {...(metricsBaseUrl ? { metricsBaseUrl } : {})}
        {...(connectionStatus ? { connectionStatus } : {})}
      />
      <TaskRows
        group={group}
        tasks={tasks}
        initialShowAllTasks={initialShowAllTasks}
        {...rowOptions}
      />
      {children}
    </div>
  );
}

function TaskGroupHeading({
  group,
  progress,
}: {
  group: TaskSnapshot;
  progress: string;
}) {
  return (
    <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
      <Icon
        icon={taskStatusIcon(group.status)}
        className={cn(
          "shrink-0",
          taskStatusColor(group.status),
          group.status === "running" && "animate-spin",
        )}
      />
      <span className="break-words">{group.name}</span>
      {progress && (
        <span className="shrink-0 text-xs text-muted-foreground">
          {progress}
        </span>
      )}
      {group.kind && (
        <span className="shrink-0 rounded-full bg-muted px-1.5 py-0 text-[10px] text-muted-foreground">
          {group.kind}
        </span>
      )}
    </h3>
  );
}

function TaskGroupStatus({ status }: { status: string }) {
  if (status === "running" || status === "pending") return null;
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs",
        taskStatusColor(status),
        taskStatusBg(status),
      )}
    >
      {status}
    </span>
  );
}

function TaskGroupCopyButton({
  group,
  tasks,
}: {
  group: TaskSnapshot;
  tasks: TaskSnapshot[];
}) {
  const { state, copy } = useCopyFlash();
  const items: DropdownMenuItem[] = [
    {
      label: "Copy as JSON",
      icon: UiJson,
      onSelect: () => copy(taskGroupJson(group, tasks)),
    },
    {
      label: "Copy errors only",
      icon: UiWarningTriangle,
      disabled: taskGroupErrorCount(tasks) === 0,
      onSelect: () => copy(taskGroupErrors(group, tasks)),
    },
  ];
  const label =
    state === "copied" ? "Copied" : state === "error" ? "Copy failed" : "Copy";
  return (
    <SplitButton
      label={label}
      icon={state === "copied" ? UiCheck : UiCopy}
      variant="ghost"
      size="sm"
      title="More copy options"
      onClick={() => copy(taskGroupMarkdown(group, tasks))}
      items={items}
    />
  );
}

function TaskGroupDetails({
  details,
  ...options
}: Pick<TaskRowOptions, "metricsBaseUrl" | "connectionStatus"> & {
  details: TaskSnapshot["details"];
}) {
  if (isTaskProcessDetails(details))
    return <TaskProcessDetailsView details={details} {...options} />;
  if (isTaskExecDetails(details))
    return <TaskExecDetailsView details={details} />;
  return null;
}

function visibleGroupTasks(tasks: TaskSnapshot[], showAll: boolean) {
  const running: TaskSnapshot[] = [];
  const pending: TaskSnapshot[] = [];
  const failedOrWarn: TaskSnapshot[] = [];
  const completed: TaskSnapshot[] = [];
  for (const task of tasks) {
    if (task.status === "running") running.push(task);
    else if (task.status === "pending") pending.push(task);
    else if (isFailedOrWarn(task)) failedOrWarn.push(task);
    else completed.push(task);
  }
  const hidden =
    Math.max(0, completed.length - MAX_COMPLETED) +
    Math.max(0, pending.length - MAX_PENDING);
  return {
    hidden,
    visible: [
      ...(showAll ? completed : completed.slice(-MAX_COMPLETED)),
      ...failedOrWarn,
      ...running,
      ...(showAll ? pending : pending.slice(0, MAX_PENDING)),
    ],
  };
}

function TaskRows({
  group,
  tasks,
  initialShowAllTasks,
  ...rowOptions
}: TaskRowOptions & {
  group: TaskSnapshot;
  tasks: TaskSnapshot[];
  initialShowAllTasks: boolean | undefined;
  promptBasePath: string;
}) {
  const [showAll, setShowAll] = useState(initialShowAllTasks ?? false);
  const { hidden, visible } = visibleGroupTasks(tasks, showAll);
  return (
    <>
      {hidden > 0 && (
        <button
          type="button"
          className={cn(
            "border-b text-xs text-muted-foreground hover:text-foreground",
            rowOptions.compact ? "py-1" : "py-1.5",
          )}
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? "▲ collapse" : `... ${hidden} more tasks`}
        </button>
      )}
      {visible.map((task) => (
        <TaskRow key={task.id} task={task} group={group} {...rowOptions} />
      ))}
    </>
  );
}
