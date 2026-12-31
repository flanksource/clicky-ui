import { useState, type ReactNode } from "react";
import { Button } from "../../components/button";
import { UiLoader, UiRefresh } from "../../icons";
import { Section } from "../../layout/Section";
import { cn } from "../../lib/utils";
import { InlineError } from "../../rpc/InlineError";
import { Icon } from "../Icon";
import { GoProfileView } from "./GoProfileView";
import { armedFacets } from "./process-facets";
import { ProcessTraceDetail } from "./ProcessTraceDetail";
import type { GoProfileRecord, ProcessNodeRow, ProcessSampleRow, StackRecord } from "./types";
import { message } from "./use-trace-read";

export type ProcessTraceDetailPaneProps = {
  /** The selected process; null renders the empty selection state. */
  node: ProcessNodeRow | null;
  /** Every process of the trace; with it a process with children offers to include them in its readings. */
  nodes?: ProcessNodeRow[];
  /** `process_samples` records. */
  samples: ProcessSampleRow[];
  /** `stacks` records. */
  stacks?: StackRecord[];
  /** `goprof` records; the process's own profiles are shown below its detail. */
  goprof?: GoProfileRecord[];
  goprofExportUrl?: string;
  /** Collects a stack of a process; without it the view offers none. */
  onCollectStack?: (key: string, transport: string) => void | Promise<void>;
  collecting?: boolean;
  collectError?: string;
  /** Reads a process's open files, sockets and connections now; without it the view offers none. */
  onRefreshFacets?: (key: string) => void | Promise<void>;
  refreshing?: boolean;
  refreshError?: string;
  /** Host content at the top of the process's overview. */
  renderLinks?: (node: ProcessNodeRow) => ReactNode;
  /** Host sections below the process's detail. */
  renderSections?: (node: ProcessNodeRow) => ReactNode;
};

function RefreshBar({ refreshing, error, onRefresh }: { refreshing: boolean; error: string | undefined; onRefresh: () => void }) {
  return (
    <>
      {error && <InlineError title="Could not refresh the facets" error={error} className="mx-density-4 my-density-1" />}
      <div className="flex shrink-0 items-center justify-end gap-2 border-b border-border px-density-4 py-density-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={refreshing}
          title="Read the open files, sockets, ports and connections of this process in full on the next sample"
          onClick={onRefresh}
        >
          <Icon icon={refreshing ? UiLoader : UiRefresh} className={cn("mr-1", refreshing && "animate-spin")} />
          Refresh facets
        </Button>
      </div>
    </>
  );
}

function Extras({ node, goprof, goprofExportUrl, renderSections }: Pick<ProcessTraceDetailPaneProps, "goprof" | "goprofExportUrl" | "renderSections"> & { node: ProcessNodeRow }) {
  const profiled = goprof?.some((record) => record.key === node.key) ?? false;
  const sections = renderSections?.(node);
  if (!profiled && !sections) return null;
  return (
    <div className="max-h-[45%] shrink-0 space-y-density-2 overflow-y-auto border-t border-border px-density-4 py-density-2" data-process-extras="">
      {profiled && (
        <Section title="Go profiles" defaultOpen>
          <GoProfileView records={goprof!} processKey={node.key} />
          {goprofExportUrl && (
            <a className="mt-2 inline-block text-xs text-primary hover:underline" href={goprofExportUrl} download>
              Download pprof
            </a>
          )}
        </Section>
      )}
      {sections}
    </div>
  );
}

/**
 * A host's action on one process, such as a refresh: which process it was last
 * asked of, so its failure is shown for that one only, and why it was rejected.
 */
function useProcessAction() {
  const [asked, setAsked] = useState<{ key: string; rejected?: string }>();
  const run = (key: string, action: () => void | Promise<void>) => {
    const attempt = { key };
    setAsked(attempt);
    void (async () => action())().catch((e: unknown) => {
      setAsked((current) => (current === attempt ? { key, rejected: message(e) } : current));
    });
  };
  const errorFor = (key: string | undefined, reported: string | undefined) =>
    asked && asked.key === key ? (asked.rejected ?? reported) : undefined;
  return { run, errorFor };
}

/**
 * One process of a trace with everything that can be done to it: its
 * `ProcessTraceDetail`, the facet refresh above it, and its Go profiles and the
 * host's sections below. `ProcessTracePanel` puts it beside the tree; a host
 * that shows the tree elsewhere uses it alone.
 */
export function ProcessTraceDetailPane({ node, nodes, samples, stacks, onCollectStack, collecting, collectError, onRefreshFacets, refreshing, refreshError, renderLinks, ...extras }: ProcessTraceDetailPaneProps) {
  const refresh = useProcessAction();
  const collection = useProcessAction();
  const canRefresh = !!onRefreshFacets && armedFacets(samples).length > 0;
  const collect = onCollectStack && ((key: string, transport: string) => collection.run(key, () => onCollectStack(key, transport)));
  const collectFailure = collection.errorFor(node?.key, collectError);
  const links = node && renderLinks?.(node);
  return (
    <div className="flex h-full min-h-0 flex-col">
      {node && canRefresh && (
        <RefreshBar
          refreshing={refreshing ?? false}
          error={refresh.errorFor(node.key, refreshError)}
          onRefresh={() => refresh.run(node.key, () => onRefreshFacets(node.key))}
        />
      )}
      <ProcessTraceDetail
        className="min-h-0 flex-1"
        node={node}
        {...(nodes ? { nodes } : {})}
        samples={samples}
        {...(stacks ? { stacks } : {})}
        {...(links ? { links } : {})}
        {...(collect ? { onCollectStack: collect } : {})}
        collecting={collecting ?? false}
        {...(collectFailure ? { collectError: collectFailure } : {})}
      />
      {node && <Extras node={node} {...extras} />}
    </div>
  );
}
