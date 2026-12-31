import { useState, type ReactNode } from "react";
import { UiServerProcess } from "../../icons";
import { DetailEmptyState } from "../../layout/Section";
import { SplitPane } from "../../layout/SplitPane";
import { cn } from "../../lib/utils";
import { ProcessTraceDetailPane, type ProcessTraceDetailPaneProps } from "./ProcessTraceDetailPane";
import { ProcessTraceFailure, ProcessTraceTree } from "./ProcessTraceTree";
import type { ProcessNodeRow } from "./types";

export type ProcessTracePanelProps = Omit<ProcessTraceDetailPaneProps, "node"> & {
  /** `process_tree` records, one per process. */
  nodes: ProcessNodeRow[];
  /** No trace has arrived yet. */
  loading?: boolean;
  /** A load failure, shown above whatever was last read, or alone when no process was. */
  error?: string;
  /** Reads again what failed; offered with the error. */
  retry?: () => void;
  /** Older samples are still being read. */
  loadingHistory?: boolean;
  /** Why there are no process details at all, shown in place of the view. */
  unavailable?: ReactNode;
  /** `key` of the selected process. Without it the panel keeps the selection. */
  selectedKey?: string | null;
  onSelect?: (key: string) => void;
  /** Without it the panel keeps the choice. */
  hideExited?: boolean;
  onHideExitedChange?: (hide: boolean) => void;
  expandAll?: boolean | null;
  onExpandAllChange?: (next: boolean | null) => void;
  className?: string;
};

/** A value the host controls when it passes it, and the panel keeps otherwise. */
function useHeld<T>(controlled: T | undefined, initial: T, onChange: ((value: T) => void) | undefined) {
  const [own, setOwn] = useState(initial);
  const set = (value: T) => {
    setOwn(value);
    onChange?.(value);
  };
  return [controlled !== undefined ? controlled : own, set] as const;
}

/**
 * The Processes view of a run: the process tree beside the selected process's
 * detail, with a resizable split, stacked when narrow. Read-only unless the
 * host passes `onCollectStack` or `onRefreshFacets`. Data arrives by props;
 * `useProcessTrace` reads a Telltale capture into them.
 */
export function ProcessTracePanel({
  nodes,
  loading,
  error,
  retry,
  loadingHistory,
  unavailable,
  selectedKey: controlledKey,
  onSelect,
  hideExited: controlledHideExited,
  onHideExitedChange,
  expandAll,
  onExpandAllChange,
  className,
  ...pane
}: ProcessTracePanelProps) {
  const [selectedKey, select] = useHeld(controlledKey, null, (key) => {
    if (key !== null) onSelect?.(key);
  });
  const [hideExited, setHideExited] = useHeld(controlledHideExited, false, onHideExitedChange);

  if (unavailable) {
    return <DetailEmptyState className={className ?? ""} icon={UiServerProcess} label="No process details" description={unavailable} />;
  }
  if (error && nodes.length === 0) {
    return (
      <div className={cn("h-full min-h-0 overflow-auto", className)}>
        <ProcessTraceFailure error={error} onRetry={retry} />
      </div>
    );
  }
  return (
    <SplitPane
      stackOnMobile
      className={cn("h-full min-h-0", className)}
      defaultSplit={45}
      minLeft={25}
      minRight={30}
      leftClass="bg-muted/30 @3xl/split-pane:border-r-2 @3xl/split-pane:border-border"
      left={
        <ProcessTraceTree
          className="h-full"
          distinguishCommands
          nodes={nodes}
          samples={pane.samples}
          selectedKey={selectedKey}
          onSelect={select}
          hideExited={hideExited}
          onHideExitedChange={setHideExited}
          {...(expandAll !== undefined ? { expandAll } : {})}
          {...(onExpandAllChange ? { onExpandAllChange } : {})}
          {...(loading !== undefined ? { loading } : {})}
          {...(error ? { error } : {})}
          {...(error && retry ? { onRetry: retry } : {})}
          {...(loadingHistory ? { loadingHistory } : {})}
        />
      }
      right={<ProcessTraceDetailPane {...pane} nodes={nodes} node={nodes.find((node) => node.key === selectedKey) ?? null} />}
    />
  );
}
