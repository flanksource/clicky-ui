import { useCallback, useMemo, useState } from "react";
import { useEventSourceFactory, type EventSourceFactory } from "../../hooks/event-source";
import { subscribeJSON } from "../../hooks/event-stream";
import { useLatest } from "../../hooks/use-latest";
import {
  processTraceClient,
  type ProcessTraceClient,
  type ProcessTraceRefs,
  type ProcessTraceSessions,
  type ProcessTraceTransport,
  type TraceRef,
} from "./process-trace-client";
import type { ProcessTraceRows } from "./process-trace-projection";
import { processReader, recordReader, type ProcessDetails } from "./process-trace-reader";
import type { GoProfileRecord, ProcessNodeRow, ProcessSampleRow, StackRecord } from "./types";
import { historyDrain, message, useTraceRead, type Sink, type Source } from "./use-trace-read";

export type UseProcessTraceOptions = Omit<ProcessTraceTransport, "mount"> & {
  /** Where the capture's store is served; nothing is fetched without it and `refs`. */
  mount?: string | undefined;
  refs?: ProcessTraceRefs | undefined;
  /** The capture is finished: it is read once and never followed or checkpointed. */
  done: boolean;
  /**
   * How a running capture is followed: over server-sent events (the
   * `processes` details stream), or by polling for new seqs.
   */
  follow: "stream" | "poll";
  /** Time between polls, counted from the end of the last one's head. */
  pollIntervalMs?: number;
  /** The process whose stack dumps and Go profiles are read. */
  selectedKey?: string | null | undefined;
  /** The live sessions a checkpoint names; without them nothing can be collected. */
  sessions?: ProcessTraceSessions | undefined;
};

/** What `ProcessTracePanel` takes, so a host can spread it straight in. */
export type ProcessTraceState = {
  /** In a finished capture, a process with no recorded exit is "ended". */
  nodes: ProcessNodeRow[];
  samples: ProcessSampleRow[];
  stacks: StackRecord[];
  goprof: GoProfileRecord[];
  /** Downloads the Go profiles as a pprof file; absent when the capture has none. */
  goprofExportUrl?: string;
  /** Nothing has been read yet and nothing has failed. */
  loading: boolean;
  /** The view is shown, and older samples or the facets behind it are still being read. */
  loadingHistory: boolean;
  /** Why the last read failed; the data is the last that was read. */
  error?: string;
  /** Present when the failed read will not be tried again by itself. */
  retry?: () => void;
  /** Present while the capture is live and its stacks session is known. */
  onCollectStack?: (key: string, transport: string) => Promise<void>;
  collecting: boolean;
  collectError?: string;
  /** Present while the capture is live and its samples session is known. */
  onRefreshFacets?: (key: string) => Promise<void>;
  refreshing: boolean;
  refreshError?: string;
};

const NO_NODES: ProcessNodeRow[] = [];
const NO_SAMPLES: ProcessSampleRow[] = [];
const NO_STACKS: StackRecord[] = [];
const NO_PROFILES: GoProfileRecord[] = [];

/** The process rows of a capture: paged reads, or the live details stream. */
function processSource(client: ProcessTraceClient, refs: ProcessTraceRefs, key: string, open: EventSourceFactory): Source<ProcessTraceRows> {
  const reader = processReader(client, refs);
  // The details stream knows no seq window: a bounded capture is polled instead.
  const bounded = [refs.tree, refs.samples, refs.facets].some((ref) => ref.afterSeq || ref.toSeq);
  const stream = (sink: Sink<ProcessTraceRows>) => {
    // The stream holds only the latest samples: any it has left behind are
    // read from the store. Its frames carry the facets.
    const behind = historyDrain({ value: reader.rows, history: { pending: reader.needsBackfill, step: reader.backfill } }, sink);
    return subscribeJSON<ProcessDetails>(open, client.detailUrl(refs.tree.stream), {
      onOpen: () => sink.report(undefined),
      onData: (details) => {
        reader.apply(details);
        behind.show();
        void behind.run(Infinity);
      },
      onError: (error, terminal) => (terminal ? sink.fail : sink.report)(error.message),
    });
  };
  return {
    key,
    head: reader.head,
    value: reader.rows,
    history: { pending: reader.pending, step: reader.older },
    ...(bounded ? {} : { stream }),
  };
}

function rowSeq(row: unknown, id: string, kind: string): number {
  const seq = (row as { seq?: unknown } | null)?.seq;
  if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq <= 0) throw new Error(`follow ${kind}: row has no valid seq`);
  if (id !== String(seq)) throw new Error(`follow ${kind}: event id does not match row seq`);
  return seq;
}

/** The records of one stream, such as stack dumps: paged reads, then a follow of the records route. */
function recordSource<T>(client: ProcessTraceClient, ref: TraceRef, key: string, open: EventSourceFactory): Source<T[]> {
  const reader = recordReader<T>(client, ref);
  return {
    key,
    head: reader.read,
    value: reader.rows,
    stream: (sink) => {
      let close: (() => void) | undefined;
      void reader.read(sink.signal).then(() => {
        sink.publish(reader.rows());
        if (sink.signal.aborted) return;
        close = subscribeJSON<T>(open, client.followUrl(reader.unread()), {
          onOpen: () => sink.report(undefined),
          onData: (row, id) => sink.publish(reader.append(rowSeq(row, id, ref.kind), row)),
          onError: (error, terminal) => (terminal ? sink.fail : sink.report)(`follow ${ref.kind}: ${error.message}`),
        });
      }, (e: unknown) => sink.fail(message(e)));
      return () => close?.();
    },
  };
}

/** Posts checkpoint params to a running session, then re-reads what it wrote. */
function useCheckpoint(client: ProcessTraceClient | undefined, session: string | undefined, reread: () => Promise<void>) {
  const [progress, setProgress] = useState<{ owner: object; busy: boolean; error?: string }>();
  // Progress belongs to the trace and session that posted: another's is not shown.
  const owner = useMemo(() => ({ client, session }), [client, session]);
  const post = useCallback(
    async (params: Record<string, string>) => {
      if (!client || !session) throw new Error("no live session to checkpoint");
      const settle = (error?: string) =>
        setProgress((current) => (current?.owner === owner ? { owner, busy: false, ...(error ? { error } : {}) } : current));
      setProgress({ owner, busy: true });
      try {
        await client.checkpoint(session, params);
        await reread();
        settle();
      } catch (e: unknown) {
        settle(message(e));
      }
    },
    [client, session, owner, reread],
  );
  const current = progress?.owner === owner ? progress : undefined;
  return { busy: current?.busy ?? false, error: current?.error, post: client && session ? post : undefined };
}

type Reload = () => Promise<void>;

/** The checkpoint actions of a live capture, each present only with its session. */
function useCheckpoints(
  client: ProcessTraceClient | undefined,
  { done, follow, sessions }: UseProcessTraceOptions,
  reload: { stacks: Reload | undefined; rows: Reload },
) {
  // A followed stream delivers what a checkpoint wrote; a poll is not waited for.
  const rereadStacks = useCallback(async () => {
    if (follow === "poll") await reload.stacks?.();
  }, [follow, reload.stacks]);
  const rereadRows = useCallback(async () => {
    if (follow === "poll") await reload.rows();
  }, [follow, reload.rows]);
  const collect = useCheckpoint(client, !done && reload.stacks ? sessions?.stacks : undefined, rereadStacks);
  const refresh = useCheckpoint(client, done ? undefined : sessions?.samples, rereadRows);
  const onCollectStack = useMemo(
    () => collect.post && ((key: string, transport: string) => collect.post!({ key, transport, reason: "manual" })),
    [collect.post],
  );
  const onRefreshFacets = useMemo(() => refresh.post && ((key: string) => refresh.post!({ key })), [refresh.post]);
  return {
    ...(onCollectStack ? { onCollectStack } : {}),
    collecting: collect.busy,
    ...(collect.error ? { collectError: collect.error } : {}),
    ...(onRefreshFacets ? { onRefreshFacets } : {}),
    refreshing: refresh.busy,
    ...(refresh.error ? { refreshError: refresh.error } : {}),
  };
}

const refsKey = (mount: string, refs: (TraceRef | undefined)[]) =>
  JSON.stringify([mount, ...refs.map((ref) => ref && [ref.kind, ref.stream, ref.afterSeq ?? 0, ref.toSeq ?? 0])]);

/**
 * The client and the three sources of a capture, rebuilt only when the capture
 * itself changes: what has been read survives a poll, a finish and a reselect.
 */
function useSources({ mount, refs, fetch, buildUrl }: UseProcessTraceOptions) {
  const open = useEventSourceFactory();
  // A host's inline fetch and URL builder must not restart the reads.
  const transport = useLatest({ fetch, buildUrl });
  const key = mount && refs ? refsKey(mount, [refs.tree, refs.samples, refs.facets, refs.stacks, refs.goprof]) : "";
  const sources = useMemo(() => {
    if (!mount || !refs) return undefined;
    const client = processTraceClient({
      mount,
      get fetch() {
        return transport.current.fetch;
      },
      get buildUrl() {
        return transport.current.buildUrl;
      },
    });
    return {
      client,
      process: processSource(client, refs, key, open),
      stacks: refs.stacks ? recordSource<StackRecord>(client, refs.stacks, key, open) : undefined,
      goprof: refs.goprof ? recordSource<GoProfileRecord>(client, refs.goprof, key, open) : undefined,
    };
    // key stands for mount and refs, which a host may rebuild on every render.
  }, [key, open]);
  const goprofExportUrl = mount && refs?.goprof
    ? processTraceClient({ mount, buildUrl }).exportUrl(refs.goprof, "pprof")
    : undefined;
  return { sources, goprofExportUrl };
}

// A finished capture saw nothing run on: without a recorded exit, a process
// only ended with it.
const ended = (nodes: ProcessNodeRow[]) => nodes.map((node) => (node.status === "running" ? { ...node, status: "ended" } : node));

/**
 * Reads a Telltale process capture (tree, samples, facets and, for a selected
 * process, stack dumps and Go profiles) and follows it while it runs. The
 * newest samples are shown first and the older ones read behind them. Every
 * read is a bounded seq window, and a seq is read once.
 */
export function useProcessTrace(options: UseProcessTraceOptions): ProcessTraceState {
  const { done, follow, pollIntervalMs = 2000, selectedKey } = options;
  const { sources, goprofExportUrl } = useSources(options);
  const cadence = { done, follow, intervalMs: pollIntervalMs };
  const rows = useTraceRead(sources?.process, cadence);
  const stacks = useTraceRead(selectedKey ? sources?.stacks : undefined, cadence);
  const goprof = useTraceRead(selectedKey ? sources?.goprof : undefined, cadence);
  const checkpoints = useCheckpoints(sources?.client, options, { stacks: sources?.stacks ? stacks.reload : undefined, rows: rows.reload });

  const read = rows.value?.nodes;
  const nodes = useMemo(() => read && (done ? ended(read) : read), [read, done]);
  const error = rows.error ?? stacks.error ?? goprof.error;
  const retries = [rows.retry, stacks.retry, goprof.retry].flatMap((retry) => (retry ? [retry] : []));
  return {
    nodes: nodes ?? NO_NODES,
    samples: rows.value?.samples ?? NO_SAMPLES,
    stacks: stacks.value ?? NO_STACKS,
    goprof: goprof.value ?? NO_PROFILES,
    ...(goprofExportUrl ? { goprofExportUrl } : {}),
    loading: !!sources && !rows.value && !rows.error,
    loadingHistory: rows.loadingHistory,
    ...(error ? { error } : {}),
    ...(retries.length > 0 ? { retry: () => retries.forEach((retry) => retry()) } : {}),
    ...checkpoints,
  };
}
