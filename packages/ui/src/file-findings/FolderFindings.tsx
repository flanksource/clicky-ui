import { useMemo, type ReactNode } from "react";
import { UiListChecks } from "../icons";
import { Tabs, type TabItem } from "../layout/Tabs";
import type { DropdownMenuItem } from "../overlay/DropdownMenu";
import type { ProblemFilters } from "./file-review/problem-filters";
import { FOLDER_PROBLEMS_VIEW } from "./file-review/views";
import { NodeActions } from "./NodeActions";
import { Problems } from "./Problems";
import { findingProblem } from "./problem-model";
import { SeverityCounts } from "./SeverityCounts";
import type { FileFinding, FileRef } from "./types";

export type FolderTabContext = {
  folder: FileRef;
  /** Every finding in the files beneath the folder. */
  findings: readonly FileFinding[];
};

/** A host-defined tab after the folder's Problems; its body fills the pane. */
export type FolderTab = Omit<TabItem, "disabled" | "countColor"> & {
  render: (ctx: FolderTabContext) => ReactNode;
};

export type FolderFindingsProps = {
  folder: FileRef;
  /** The folder's row label in the tree. */
  name: string;
  /** Shows `name` in the header; off when the host shows the path elsewhere. Default true. */
  showPath?: boolean | undefined;
  findings: readonly FileFinding[];
  /** `FOLDER_PROBLEMS_VIEW` or the id of one of `tabs`. */
  view: string;
  onViewChange: (view: string) => void;
  problemFilters: ProblemFilters;
  onProblemFiltersChange: (filters: ProblemFilters) => void;
  /** Opens a file, at a finding's line when one is given. */
  onOpenFile: (file: FileRef, line?: number) => void;
  getFindingActions?: ((finding: FileFinding) => DropdownMenuItem[]) | undefined;
  actions?: DropdownMenuItem[] | undefined;
  tabs?: readonly FolderTab[] | undefined;
};

/** Grouped by file in the order findings arrive (the tree's order), each file worst first. */
function FolderProblems({
  findings,
  problemFilters,
  onProblemFiltersChange,
  onOpenFile,
  getFindingActions,
}: Pick<FolderFindingsProps, "findings" | "problemFilters" | "onProblemFiltersChange" | "onOpenFile" | "getFindingActions">) {
  const problems = useMemo(() => findings.map(findingProblem), [findings]);
  return (
    <Problems
      problems={problems}
      groupByDocument
      filters={problemFilters}
      onFiltersChange={onProblemFiltersChange}
      onOpen={({ finding }) => onOpenFile({ workDir: finding.workDir, file: finding.file }, finding.line)}
      openLabel="Open in file"
      onOpenDocument={(location) => {
        if (location.kind !== "file") throw new Error(`FolderFindings: expected a file location, got ${location.kind}`);
        onOpenFile({ workDir: location.workDir, file: location.file });
      }}
      getActions={getFindingActions && (({ finding }) => getFindingActions(finding))}
    />
  );
}

/**
 * A folder in the findings tree: every finding beneath it on a Problems tab,
 * grouped by file, plus the host's folder tabs. Nothing is loaded: problems
 * are listed without source context, and picking one opens its file.
 */
export function FolderFindings({ folder, name, showPath = true, findings, view, onViewChange, actions, tabs = [], ...problems }: FolderFindingsProps) {
  const hostTab = tabs.find((tab) => tab.id === view);
  if (!hostTab && view !== FOLDER_PROBLEMS_VIEW)
    throw new Error(`FolderFindings: view ${JSON.stringify(view)} is neither "${FOLDER_PROBLEMS_VIEW}" nor one of \`tabs\` (${tabs.map((t) => t.id).join(", ") || "none"})`);
  return (
    <div className="flex h-full min-h-0 flex-col" data-folder-findings={folder.file}>
      <div className="flex min-w-0 items-center gap-2 border-b border-border px-density-4 py-density-2" data-file-header="">
        {showPath && (
          <span className="min-w-0 truncate font-mono text-sm" title={folder.workDir ? `${folder.workDir}/${folder.file}` : folder.file}>
            {name}
          </span>
        )}
        <SeverityCounts findings={findings} />
        <span className="flex-1" />
        <NodeActions items={actions ?? []} label="Folder actions" />
      </div>
      <Tabs
        className="shrink-0 px-density-2"
        value={view}
        onChange={onViewChange}
        tabs={[
          { id: FOLDER_PROBLEMS_VIEW, label: "Problems", icon: UiListChecks, count: findings.length },
          ...tabs.map(({ render: _render, ...tab }) => tab),
        ]}
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {hostTab ? hostTab.render({ folder, findings }) : <FolderProblems findings={findings} {...problems} />}
      </div>
    </div>
  );
}
