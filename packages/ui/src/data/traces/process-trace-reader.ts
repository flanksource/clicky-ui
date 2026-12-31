import type { ProcessTraceClient, ProcessTraceRefs, TraceRef } from "./process-trace-client";
import {
  ProcessProjection,
  type FacetChange,
  type ProcessIdentity,
  type ProcessMetric,
  type ProcessTraceRows,
  type SampleMark,
} from "./process-trace-projection";

// The most records one request asks for. A store route may refuse a large
// answer, so rows that can be long (commands, stack dumps) come in smaller pages.
const PAGE = { tree: 200, samples: 2000, facets: 2000, records: 200 };

/** A stream's forward position: a seq read once is never asked for again. */
function streamCursor<T>(client: ProcessTraceClient, ref: TraceRef, page: number) {
  const start = ref.afterSeq ?? 0;
  let after = start;
  return {
    start,
    get after() {
      return after;
    },
    skipTo(seq: number) {
      after = seq;
    },
    /** How far the stream can be read now: its latest seq, no further than the ref's window. */
    async latest(signal: AbortSignal): Promise<number> {
      const seq = await client.latestSeq(ref, signal);
      if (seq < after && after > start) throw new Error(`stream ${ref.stream} went back from seq ${after} to ${seq}`);
      return ref.toSeq ? Math.min(seq, ref.toSeq) : seq;
    },
    /** Reads through `high` a page at a time, moving past a page only once `apply` took it. */
    async readThrough(high: number, signal: AbortSignal, apply: (rows: T[]) => void | Promise<void>) {
      while (after < high) {
        const to = Math.min(high, after + page);
        await apply(await client.records<T>(ref, after, to, signal));
        after = to;
      }
    },
  };
}

// Reads of one reader run one after another, so no two move its cursors at once.
function turns() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(run: () => Promise<T>): Promise<T> => {
    const next = last.then(run, run);
    last = next;
    return next;
  };
}

export type ProcessDetails = { identities: ProcessIdentity[]; metrics: ProcessMetric[]; facets: FacetChange[] };

/** The three streams of a capture read into one projection, new rows forward from a head. */
function processStreams(client: ProcessTraceClient, refs: ProcessTraceRefs) {
  const projection = new ProcessProjection();
  const tree = streamCursor<ProcessIdentity>(client, refs.tree, PAGE.tree);
  const samples = streamCursor<ProcessMetric>(client, refs.samples, PAGE.samples);
  const facets = streamCursor<FacetChange>(client, refs.facets, PAGE.facets);
  const readTree = (high: number, signal: AbortSignal) => tree.readThrough(high, signal, (rows) => projection.addIdentities(rows));

  // A tree row recorded again (an exit, a new peak) moves past the seq already
  // read, so a sample can name a process before its row has been.
  async function addMetrics(metrics: ProcessMetric[], signal: AbortSignal) {
    while (projection.hasUnknown(metrics)) {
      const high = await tree.latest(signal);
      if (high <= tree.after) break;
      await readTree(high, signal);
    }
    projection.addMetrics(metrics);
  }

  return { projection, tree, samples, facets, readTree, addMetrics };
}

/** The sample pages older than the first one read, newest of them first. */
function sampleHistory(client: ProcessTraceClient, ref: TraceRef, { projection, samples, addMetrics }: ReturnType<typeof processStreams>) {
  // Everything at or below this seq is unread; unset until a head is chosen.
  let unread: number | undefined;
  return {
    started: () => unread !== undefined,
    /** Leaves everything through `seq` to be read backwards, and the forward cursor after it. */
    startAt(seq: number) {
      unread = seq;
      samples.skipTo(seq);
    },
    remaining: () => unread !== undefined && unread > samples.start && !projection.full(),
    async readPage(signal: AbortSignal) {
      const from = Math.max(samples.start, unread! - PAGE.samples);
      await addMetrics(await client.records<ProcessMetric>(ref, from, unread!, signal), signal);
      unread = from;
    },
  };
}

/**
 * Gathers a capture's tree, samples and facets: the newest first, then the
 * history behind it a page at a time, so the first view does not wait for it.
 */
export function processReader(client: ProcessTraceClient, refs: ProcessTraceRefs) {
  const streams = processStreams(client, refs);
  const { projection, tree, samples, facets, readTree, addMetrics } = streams;
  const history = sampleHistory(client, refs.samples, streams);
  const inTurn = turns();
  let facetsHigh = 0;
  // Set once the history and the facets have been read up to the first view.
  let caughtUp = false;
  let framed = false;
  const facetsBehind = () => facets.after < facetsHigh;
  const settle = () => {
    caughtUp ||= history.started() && !history.remaining() && !facetsBehind();
  };
  const addFacets = (rows: FacetChange[]) => projection.addFacetChanges(rows);
  const { noteFrame, needsBackfill, backfill } = liveReads(streams, history, skippedSamples(client, refs.samples, streams), inTurn);

  return {
    /** Reads what is new. The first read takes the tree and only the newest page of samples. */
    head: (signal: AbortSignal) => inTurn(async () => {
      framed = false;
      // The samples' seq first: the tree read after it holds every process they name.
      const samplesHigh = await samples.latest(signal);
      const [treeHigh, latestFacets] = await Promise.all([tree.latest(signal), facets.latest(signal)]);
      facetsHigh = latestFacets;
      await readTree(treeHigh, signal);
      if (!history.started()) history.startAt(Math.max(samples.start, samplesHigh - PAGE.samples));
      await samples.readThrough(samplesHigh, signal, (rows) => addMetrics(rows, signal));
      if (caughtUp) await facets.readThrough(facetsHigh, signal, addFacets);
      settle();
    }),
    /** Whether a read head still has facets or older samples to take. */
    pending: () => history.started() && !caughtUp,
    /** One step behind the head: a page of facets and a page of older samples. */
    older: (signal: AbortSignal) => inTurn(async () => {
      if (facetsBehind()) await facets.readThrough(Math.min(facetsHigh, facets.after + PAGE.facets), signal, addFacets);
      if (history.remaining()) await history.readPage(signal);
      settle();
    }),
    needsBackfill, backfill,
    /** Takes one frame of the live details stream, which carries the held facets itself. */
    apply(details: ProcessDetails) {
      noteFrame(details.metrics);
      projection.addIdentities(details.identities);
      projection.addMetrics(details.metrics);
      projection.replaceFacets(details.facets);
      framed = true;
    },
    rows: (): ProcessTraceRows => projection.snapshot({ facets: caughtUp || framed }),
  };
}

/** The samples a live stream skipped, read from the newest back to the ticks already held. */
function skippedSamples(client: ProcessTraceClient, ref: TraceRef, { projection, samples, addMetrics }: ReturnType<typeof processStreams>) {
  let gap: { since: SampleMark; unread?: number } | undefined;
  return {
    pending: () => !!gap,
    /** Every tick after `held` may be missing. An unread earlier gap keeps its start. */
    mark(held: SampleMark) {
      gap = { since: gap?.since ?? held };
    },
    async readPage(signal: AbortSignal) {
      const reading = gap!;
      const to = reading.unread ?? (await samples.latest(signal));
      const from = Math.max(samples.start, to - PAGE.samples);
      const rows = await client.records<ProcessMetric>(ref, from, to, signal);
      await addMetrics(rows, signal);
      // A gap marked while this page was read starts again from the newest.
      if (gap !== reading) return;
      const oldest = rows[0];
      const reached =
        from <= samples.start || (!!oldest && (oldest.tick <= reading.since.tick || projection.covers(oldest, reading.since)));
      gap = reached ? undefined : { since: reading.since, unread: from };
    },
  };
}

/** The store reads behind a live stream, for the samples its frames have left behind. */
function liveReads({ projection, samples }: ReturnType<typeof processStreams>, history: ReturnType<typeof sampleHistory>, skipped: ReturnType<typeof skippedSamples>, inTurn: ReturnType<typeof turns>) {
  // Set when the first frame began after the capture did.
  let startedLate = false;
  return {
    /** Takes a frame's samples before they are held: it holds only the latest ones. */
    noteFrame(metrics: ProcessMetric[]) {
      const held = projection.newest;
      const first = metrics[0]?.tick;
      // Ticks are consecutive from 1: only a later one than the next left some out.
      if (first === undefined || first <= held.tick + 1) return;
      if (held.tick) skipped.mark(held);
      else startedLate = true;
    },
    /** Whether the stream's window has left some samples to be read from the store. */
    needsBackfill: () => skipped.pending() || (history.started() ? history.remaining() : startedLate || projection.missingSamples()),
    /** One page of the samples behind a live stream, newest first. */
    backfill: (signal: AbortSignal) => inTurn(async () => {
      if (skipped.pending()) return skipped.readPage(signal);
      if (!history.started()) history.startAt(await samples.latest(signal));
      if (history.remaining()) await history.readPage(signal);
    }),
  };
}

/** Gathers the records of one stream, such as stack dumps. */
export function recordReader<T>(client: ProcessTraceClient, ref: TraceRef) {
  const cursor = streamCursor<T>(client, ref, PAGE.records);
  const inTurn = turns();
  let rows: T[] = [];
  return {
    read: (signal: AbortSignal) => inTurn(async () => {
      const high = await cursor.latest(signal);
      await cursor.readThrough(high, signal, (page) => {
        rows = rows.concat(page);
      });
    }),
    rows: () => rows,
    /** The window a follow of this stream starts at. */
    unread: (): TraceRef => ({ ...ref, afterSeq: cursor.after }),
    /** Takes a followed row, once. */
    append(seq: number, row: T): T[] {
      if (seq > cursor.after) {
        cursor.skipTo(seq);
        rows = [...rows, row];
      }
      return rows;
    },
  };
}
