import { Icon } from "../Icon";
import { ElapsedDuration } from "../ElapsedDuration";
import { Badge } from "../Badge";
import { IconButton } from "../../components/IconButton";
import { UiClass, UiRefresh, UiStop } from "../../icons";
import { cn } from "../../lib/utils";
import type { Test } from "./types";
import { useTestRunner } from "./context";
import {
  formatTestDuration,
  humanizeName,
  outcomeFor,
  sum,
  testStatus,
  totalDuration,
} from "./status";
import { toolKeyFor } from "./marks";
import { OutcomeIcon, ToolIcon } from "./MarkIcons";

const NAME_TONE: Record<string, string> = {
  failed: "text-red-600 dark:text-red-400",
  timedout: "text-amber-600 dark:text-amber-400",
  warned: "text-amber-600 dark:text-amber-400",
  aborted: "text-muted-foreground",
  running: "text-blue-600 dark:text-blue-400",
  skipped: "text-muted-foreground",
  pending: "text-muted-foreground",
  passed: "text-foreground",
};

const MESSAGE_STATUSES = new Set(["failed", "timedout", "warned", "aborted", "skipped"]);

/**
 * Per-status roll-up count badges shown on a container row. A roll-up that is
 * all passed shows none: the row's green outcome icon already says so, and a
 * lone green count only repeats it. The passed count shows beside any other
 * status.
 */
function CountBadges({ node }: { node: Test }) {
  const s = sum(node);
  if (s.total === 0 || s.passed === s.total) return null;
  return (
    <span className="flex shrink-0 items-center gap-1">
      {s.passed > 0 && <Badge tone="success" variant="outline" className="rounded-sm" size="xxs" count={s.passed} />}
      {s.failed > 0 && <Badge tone="danger" variant="outline" className="rounded-sm" size="xxs" count={s.failed} />}
      {s.warned > 0 && <Badge tone="warning" variant="outline" className="rounded-sm" size="xxs" count={s.warned} />}
      {s.timedout > 0 && <Badge tone="danger" variant="outline" className="rounded-sm" size="xxs" count={s.timedout} />}
      {s.aborted > 0 && <Badge tone="neutral" variant="outline" className="rounded-sm" size="xxs" count={s.aborted} />}
      {s.skipped > 0 && <Badge tone="neutral" variant="outline" className="rounded-sm" size="xxs" count={s.skipped} />}
      {s.running > 0 && <Badge tone="info" variant="outline" className="rounded-sm" size="xxs" count={s.running} />}
      {s.pending > 0 && <Badge tone="neutral" variant="outline" className="rounded-sm" size="xxs" count={s.pending} />}
    </span>
  );
}

/**
 * Renders one test tree row: status icon, optional adapter decoration + framework
 * icon, status-colored name, duration, per-status count badges, and (when the
 * runner exposes the handlers) rerun/stop buttons. Designed as the `renderRow`
 * for the clicky `Tree`.
 */
export function TestTreeNode({ node, selected }: { node: Test; selected: boolean }) {
  const runner = useTestRunner();
  const hasChildren = (node.children?.length ?? 0) > 0;
  const status = testStatus(node);
  const leadingAdapter = runner.adapters.resolveRowLeading(node, runner);
  const message = rowMessage(node, status);

  return (
    <>
      <RowIcons node={node} />
      {leadingAdapter?.renderRowLeading?.({ node, runner })}

      <span
        className={cn(
          "min-w-0 truncate",
          selected ? "font-semibold" : "font-medium",
          (status && NAME_TONE[status]) || "text-foreground",
        )}
        title={message || undefined}
      >
        {runner.adapters.resolveRowLabel(node, runner) ?? humanizeName(node.name, node.framework)}
      </span>
      {/* The verdict trails the name on the same line and gives way first. */}
      {message ? (
        <span
          className="min-w-0 flex-1 shrink-[100] truncate text-xs text-muted-foreground"
          title={message}
          data-row-message=""
        >
          {message}
        </span>
      ) : (
        <span className="flex-1" />
      )}

      <RowProgress node={node} />
      <RowDuration node={node} hasChildren={hasChildren} />
      {hasChildren && <CountBadges node={node} />}
      <RowActions node={node} />
    </>
  );
}

function rowMessage(node: Test, status: string | null | undefined): string {
  const taskInFlight = node.framework === "task" && (status === "running" || status === "pending");
  const showMessage = status && (MESSAGE_STATUSES.has(status) || taskInFlight);
  return showMessage ? (node.message ?? "").trim() : "";
}

function RowIcons({ node }: { node: Test }) {
  const runner = useTestRunner();
  const outcome = outcomeFor(node);
  const fwNode = runner.adapters.resolveFrameworkIcon(node, runner)?.renderFrameworkIcon?.({ node, runner });
  return (
    <>
      {outcome ? (
        <OutcomeIcon outcome={outcome} />
      ) : (
        <Icon icon={UiClass} className="shrink-0 text-muted-foreground" />
      )}
      {fwNode != null ? (
        <span className="flex shrink-0 items-center text-sm">{fwNode}</span>
      ) : (
        <ToolIcon tool={toolKeyFor(node)} className="text-sm" />
      )}
    </>
  );
}

function RowProgress({ node }: { node: Test }) {
  const { progress } = node;
  if (!progress || !(progress.total > 0 || progress.phase) || node.passed || node.failed) return null;
  return (
    <span className="flex min-w-0 items-center gap-1 text-xs text-blue-600 dark:text-blue-400" data-row-progress="">
      {progress.phase && <span className="truncate" title={progress.phase}>{progress.phase}</span>}
      {progress.total > 0 && (
        <span className="shrink-0 tabular-nums">
          {progress.done}/{progress.total}
        </span>
      )}
    </span>
  );
}

function RowDuration({ node, hasChildren }: { node: Test; hasChildren: boolean }) {
  const dur = node.duration || (hasChildren ? totalDuration(node) : 0);
  const live = !!node.running && !!node.started && !node.duration;
  if (live) {
    return (
      <ElapsedDuration
        startedAt={node.started}
        finishedAt={undefined}
        format={(ms) => formatTestDuration(ms * 1e6)}
        className="shrink-0 text-xs text-muted-foreground"
      />
    );
  }
  return dur > 0 ? <span className="shrink-0 text-xs text-muted-foreground">{formatTestDuration(dur)}</span> : null;
}

function RowActions({ node }: { node: Test }) {
  const runner = useTestRunner();
  // A running row's trailing slot is its elapsed timer, not a rerun it cannot take yet.
  const canRerun = !!runner.onRerun && node.framework !== "task" && !node.running;
  const canStop = !!runner.onStop && !!node.can_stop && !!node.task_id;
  return (
    <>
      {canStop && (
        <IconButton
          icon={UiStop}
          label="Stop"
          disabled={runner.busy.stop}
          onClick={(e) => {
            e.stopPropagation();
            runner.onStop!(node);
          }}
        />
      )}
      {canRerun && (
        <IconButton
          icon={UiRefresh}
          label="Rerun"
          disabled={runner.busy.rerun}
          onClick={(e) => {
            e.stopPropagation();
            runner.onRerun!(node);
          }}
        />
      )}
    </>
  );
}
