import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "../Icon";
import { Button } from "../../components/button";
import { Select } from "../../components/select";
import { SplitButton } from "../../components/SplitButton";
import { useCopyFlash, type CopyFlashPayload, type CopyFlashState } from "../../components/clipboard";
import type { DropdownMenuItem } from "../../overlay/DropdownMenu";
import { cn } from "../../lib/utils";
import { JsonView } from "../JsonView";
import { TabButton, type TabButtonVariant } from "../TabButton";
import { OpenInFilesLink } from "../OpenInFilesLink";
import { relPath } from "../lint/paths";
import {
  UiCheck,
  UiClass,
  UiClock,
  UiCopy,
  UiHourglass,
  UiJson,
  UiRefresh,
  UiStop,
  UiWarningCircle,
} from "../../icons";
import type { Test } from "./types";
import { useTestRunner } from "./context";
import { DetailTabSelectProvider } from "./detailTabContext";
import { buildNodeBrief, buildNodeJson, primaryCopyItem, type CopyItem } from "./copy";
import { formatTestDuration, outcomeFor, sum } from "./status";
import { toolKeyFor } from "./marks";
import { OutcomeIcon, ToolIcon } from "./MarkIcons";
import { TestFailureDetail, TestOutput } from "./TestFailureDetail";
import { TestAttemptDetail } from "./TestAttemptDetail";
import { TestViewToggle } from "./TestViewToggle";

/** Built-in detail body — used when no adapter contributes `renderDetail`. */
function DefaultDetailBody({ node }: { node: Test }) {
  const runner = useTestRunner();
  const attempt = node.attempts?.at(-1);
  const hasChildren = (node.children?.length ?? 0) > 0;
  const counts = hasChildren ? sum(node) : null;
  return (
    <div className="space-y-4 p-density-4">
      {node.message && !node.failure_detail && (
        <p className="whitespace-pre-wrap break-words text-sm">{node.message}</p>
      )}
      {node.failure_detail && <TestFailureDetail failure={node.failure_detail} />}
      <TestOutput node={node} />
      {attempt && (
        <TestAttemptDetail
          key={`${attempt.run_kind ?? ""}:${attempt.sequence}`}
          attempt={attempt}
          {...(runner.fetchProcessMetrics ? { fetchProcessMetrics: runner.fetchProcessMetrics } : {})}
        />
      )}
      {counts && counts.total > 0 && (
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          <span>{counts.total} total</span>
          {counts.passed > 0 && <span>{counts.passed} passed</span>}
          {counts.failed > 0 && <span>{counts.failed} failed</span>}
          {counts.skipped > 0 && <span>{counts.skipped} skipped</span>}
        </div>
      )}
      {node.detail != null && (
        <div className="space-y-1">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Detail</div>
          <JsonView data={node.detail} />
        </div>
      )}
    </div>
  );
}

type CopyableItem = Extract<CopyItem, { value: unknown }>;

// A loaded value goes through `{ plain }` so the clipboard write stays inside the click's user activation.
function copyPayload(item: CopyableItem): CopyFlashPayload {
  const { value } = item;
  return typeof value === "string" ? value : { plain: Promise.resolve().then(() => value.call(item)) };
}

function copyMenuItem(item: CopyItem, copy: (payload: CopyFlashPayload) => void): DropdownMenuItem {
  const icon = item.icon ? { icon: item.icon } : {};
  if ("reason" in item) {
    return { label: item.label, ...icon, disabled: true, title: item.reason, onSelect: () => {} };
  }
  return { label: item.label, ...icon, onSelect: () => copy(copyPayload(item)) };
}

const COPY_LABEL = {
  idle: "Copy details",
  pending: "Copying…",
  copied: "Copied",
  error: "Copy failed",
} as const satisfies Record<CopyFlashState, string>;
const COPY_ICON = {
  idle: UiCopy,
  pending: UiHourglass,
  copied: UiCheck,
  error: UiWarningCircle,
} as const satisfies Record<CopyFlashState, unknown>;

/**
 * "Copy details" split button: the primary action copies a summarized Markdown
 * brief of the generic sections plus every matching adapter's `copy` sections,
 * each cut to a few lines with a pointer to the file on disk that has the rest;
 * the menu offers the whole brief, the node as JSON and the adapters' items,
 * disabled with a reason when they have nothing to copy. An adapter item marked
 * `primary` (e.g. an AI prompt for a failing node) takes over the primary
 * action and label, and the brief moves into the menu as "Copy details". The
 * label flips to "Copied" or "Copy failed".
 */
function CopyDetailsButton({ node }: { node: Test }) {
  const runner = useTestRunner();
  const { state, copy } = useCopyFlash();
  const sections = useMemo(() => runner.adapters.resolveCopy(node, runner), [node, runner]);
  const primary = primaryCopyItem(sections.items);
  const copyBrief = () => copy(buildNodeBrief(node, sections));
  const items: DropdownMenuItem[] = [
    ...(primary ? [{ label: "Copy details", icon: UiCopy, onSelect: copyBrief }] : []),
    { label: "Copy full details", icon: UiCopy, onSelect: () => copy(buildNodeBrief(node, sections, { full: true })) },
    { label: "Copy as JSON", icon: UiJson, onSelect: () => copy(buildNodeJson(node)) },
    ...sections.items.filter((item) => item !== primary).map((item) => copyMenuItem(item, copy)),
  ];
  return (
    <SplitButton
      label={state === "idle" && primary ? primary.label : COPY_LABEL[state]}
      icon={state === "idle" && primary?.icon ? primary.icon : COPY_ICON[state]}
      variant="outline"
      size="sm"
      align="right"
      title="More copy options"
      onClick={primary ? () => copy(copyPayload(primary)) : copyBrief}
      items={items}
    />
  );
}

type DetailHeaderProps = { node: Test; actionNode: Test; actions?: ReactNode; attemptChooser?: ReactNode };

/** The attempt chooser, adapter actions, copy and rerun/stop controls for the shown node. */
function DetailActions({ node, actionNode, actions, attemptChooser }: DetailHeaderProps) {
  const runner = useTestRunner();
  const canRerun = !!runner.onRerun && actionNode.framework !== "task";
  const canStop = !!runner.onStop && !!actionNode.can_stop && !!actionNode.task_id;
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1" data-detail-actions="">
      {attemptChooser}
      {actions}
      {/* The list view carries the toggle in its toolbar, so its inline detail doesn't repeat it. */}
      {runner.view !== "list" && <TestViewToggle />}
      <CopyDetailsButton node={node} />
      {canRerun && (
        <Button
          size="sm"
          disabled={runner.busy.rerun}
          onClick={() => runner.onRerun!(actionNode)}
          title="Rerun this test or subtree"
        >
          <Icon icon={UiRefresh} className="mr-1 text-sm" />
          {runner.busy.rerun ? "Running..." : "Rerun"}
        </Button>
      )}
      {canStop && (
        <Button
          size="sm"
          variant="destructive"
          disabled={runner.busy.stop}
          onClick={() => runner.onStop!(actionNode)}
          title="Stop this running task"
        >
          <Icon icon={UiStop} className="mr-1 text-sm" />
          {runner.busy.stop ? "Stopping..." : "Stop"}
        </Button>
      )}
    </div>
  );
}

function DetailHeader(props: DetailHeaderProps) {
  const { node } = props;
  const runner = useTestRunner();
  const outcome = outcomeFor(node);
  const location = node.file ? `${node.file}${node.line ? `:${node.line}` : ""}` : undefined;
  const frameworkBadge = runner.adapters.resolveFrameworkBadge(node, runner);
  return (
    <div
      className="flex min-w-0 items-center gap-2 border-b border-border px-density-4 py-density-2"
      data-detail-header=""
    >
      {outcome ? (
        <OutcomeIcon outcome={outcome} className="text-lg" />
      ) : (
        <Icon icon={UiClass} className="shrink-0 text-lg text-muted-foreground" />
      )}
      <h2 className="min-w-0 shrink truncate text-base font-semibold" title={node.name}>
        {node.name}
      </h2>
      {node.framework && (
        <span
          className="inline-flex shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
          data-framework-badge=""
        >
          <ToolIcon tool={toolKeyFor(node)} className="text-sm" />
          {node.framework}
          {frameworkBadge != null && (
            <>
              <span aria-hidden="true">·</span>
              {frameworkBadge}
            </>
          )}
        </span>
      )}
      {node.duration ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
          <Icon icon={UiClock} className="text-xs" />
          {formatTestDuration(node.duration)}
        </span>
      ) : null}
      {location && (
        <span
          className="min-w-0 shrink-[100] truncate font-mono text-xs text-muted-foreground"
          title={location}
        >
          {location}
        </span>
      )}
      {node.file && runner.onOpenFile && (
        <OpenInFilesLink
          className="shrink-0"
          onOpenFile={runner.onOpenFile}
          target={{
            file: relPath(node.file, node.work_dir)!,
            ...(node.work_dir ? { workDir: node.work_dir } : {}),
            ...(node.line ? { line: node.line } : {}),
          }}
        />
      )}
      <DetailActions {...props} />
    </div>
  );
}

/**
 * The right pane. Resolves the node's adapter for body / tabs / header actions,
 * falling back to the built-in default body. Shows an empty state when nothing
 * is selected.
 *
 * `header="actions"` drops the node's identity (outcome, name, tool, duration,
 * location) for hosts that already show it, e.g. an expandable card, and keeps
 * only the controls, in the tab row when there are tabs. `tabVariant` picks the
 * tab row style (filled `pill`, the default, or `underline`).
 */
export function TestDetailPanel({ header = "full", tabVariant = "pill" }: { header?: "full" | "actions"; tabVariant?: TabButtonVariant } = {}) {
  const runner = useTestRunner();
  const { activeTab, setActiveTab } = useActiveDetailTab();
  const { selected } = runner;
  if (!selected) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        <div className="text-center">
          <Icon icon={UiClass} className="mb-2 block text-4xl" />
          Select a test to view its details.
        </div>
      </div>
    );
  }
  return <SelectedTestDetail selected={selected} header={header} tabVariant={tabVariant} activeTab={activeTab} setActiveTab={setActiveTab} />;
}

// Tab state is controlled when the host supplies activeTab (e.g. to mirror it
// into the URL); otherwise the panel owns it. The render tolerates an
// unknown id by falling back to the built-in "detail" tab.
function useActiveDetailTab() {
  const runner = useTestRunner();
  const [internalTab, setInternalTab] = useState<string>("detail");
  const controlled = runner.activeTab !== undefined;
  const setActiveTab = (id: string) => {
    if (controlled) runner.onTabChange?.(id);
    else setInternalTab(id);
  };
  return { activeTab: runner.activeTab ?? internalTab, setActiveTab };
}

function attemptLabel(a: { id: number; status: string; durationMs?: number | undefined }, total: number) {
  const duration = a.durationMs !== undefined ? ` · ${formatTestDuration(a.durationMs * 1e6)}` : "";
  return `Attempt ${a.id}/${total} · ${a.status}${duration}`;
}

function useAttemptSelection(selected: Test) {
  const runner = useTestRunner();
  const [attemptSelection, setAttemptSelection] = useState<{ key: string; id: number } | null>(null);
  const attempts = runner.adapters.resolveAttempts(selected, runner);
  const key = selected.task_id ?? selected.name;
  const attemptId = runner.activeAttempt ?? (attemptSelection?.key === key ? attemptSelection.id : undefined);
  const attempt = attempts.find((a) => a.id === attemptId) ?? attempts.at(-1);
  const multiple = attempts.length > 1 && !!attempt;
  const onChange = (id: number) => {
    if (runner.onAttemptChange) runner.onAttemptChange(id);
    else setAttemptSelection({ key, id });
  };
  const chooser = multiple && attempt ? (
    <div className="w-44 shrink-0">
      <Select
        aria-label="Attempt"
        value={String(attempt.id)}
        className="h-7 text-xs"
        onChange={(event) => onChange(Number(event.target.value))}
        options={attempts.map((a) => ({ value: String(a.id), label: attemptLabel(a, attempts.length) }))}
      />
    </div>
  ) : null;
  return { node: multiple && attempt ? attempt.node : selected, attemptChooser: chooser };
}

type DetailTab = { id: string; label: string; render: () => ReactNode };

function resolveDetailTabs(node: Test, tabs: DetailTab[]): DetailTab[] {
  const hasOutput = !!(node.log || node.stdout || node.stderr);
  if (!hasOutput || tabs.some((tab) => tab.id === "stdout")) return tabs;
  const stdout: DetailTab = {
    id: "stdout",
    label: "Stdout",
    render: () => <div className="p-density-4"><TestOutput node={node} view="full" /></div>,
  };
  return [stdout, ...tabs];
}

function SelectedTestDetail({
  selected,
  header,
  tabVariant,
  activeTab,
  setActiveTab,
}: {
  selected: Test;
  header: "full" | "actions";
  tabVariant: TabButtonVariant;
  activeTab: string;
  setActiveTab: (id: string) => void;
}) {
  const runner = useTestRunner();
  const { node, attemptChooser } = useAttemptSelection(selected);
  const detailAdapter = runner.adapters.resolveDetail(node, runner);
  const actionAdapter = runner.adapters.resolveActions(selected, runner);
  const tabs = resolveDetailTabs(node, runner.adapters.resolveTabs(node, runner));
  const ownsScroll = runner.adapters.ownsScroll(node, runner);

  const body = (
    <DetailTabSelectProvider value={setActiveTab}>
      {detailAdapter?.renderDetail
        ? detailAdapter.renderDetail({ node, runner })
        : <DefaultDetailBody node={node} />}
    </DetailTabSelectProvider>
  );
  const actions = actionAdapter?.nodeActions?.({ node: selected, runner });

  // A size container, so log blocks can cap themselves at a share of the pane (cqh).
  const detailRegion = cn("min-h-0 flex-1 [container-type:size]", !ownsScroll && "overflow-y-auto");

  const headerProps: DetailHeaderProps = { node, actionNode: selected, actions, attemptChooser };
  const fullHeader = header === "full";

  // No extra tabs → just the body under the header.
  if (tabs.length === 0) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        {fullHeader ? (
          <DetailHeader {...headerProps} />
        ) : (
          <div className="flex shrink-0 border-b border-border px-density-2 py-density-1">
            <DetailActions {...headerProps} />
          </div>
        )}
        <div className={detailRegion}>{body}</div>
      </div>
    );
  }

  const detailTab = { id: "detail", label: "Detail", render: () => body };
  const allTabs = [detailTab, ...tabs];
  const active = allTabs.find((t) => t.id === activeTab) ?? detailTab;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {fullHeader && <DetailHeader {...headerProps} />}
      <DetailTabStrip
        tabs={allTabs}
        activeId={active.id}
        onSelect={setActiveTab}
        variant={tabVariant}
        trailing={fullHeader ? null : <DetailActions {...headerProps} />}
      />
      <div className={detailRegion}>{active.render()}</div>
    </div>
  );
}

function DetailTabStrip({
  tabs,
  activeId,
  onSelect,
  variant,
  trailing,
}: {
  tabs: DetailTab[];
  activeId: string;
  onSelect: (id: string) => void;
  variant: TabButtonVariant;
  trailing: ReactNode;
}) {
  return (
    <div className={cn("flex shrink-0 items-center gap-1 border-b border-border px-density-2", variant === "underline" ? "items-stretch" : "py-density-1")}>
      {tabs.map((t) => (
        <TabButton key={t.id} active={activeId === t.id} onClick={() => onSelect(t.id)} label={t.label} variant={variant} />
      ))}
      {trailing}
    </div>
  );
}
