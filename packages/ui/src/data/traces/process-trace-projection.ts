import type { ProcessDescriptor, ProcessNodeRow, ProcessSampleRow } from "./types";

/** A row of the `process` stream. A capture records it again when the process exits. */
export type ProcessIdentity = Omit<ProcessNodeRow, "status" | "lastSeenAt" | "cpuPercent" | "rssBytes" | "peakRssBytes"> & {
  firstObservedAt: string;
  /** Set by a recorder that keeps peaks; without it they are worked out from the samples read. */
  peakRssBytes?: number | null;
};

/** A row of the `process_metrics` stream. */
export type ProcessMetric = {
  entity: string;
  observedAt: string;
  tick: number;
  rssBytes: number;
  memoryPercent: number;
  cpuPercent: number | null;
  diskReadBytes?: number | null;
  diskWriteBytes?: number | null;
  openFiles?: number | null;
  receivingSockets?: number | null;
  connectionsIn?: number | null;
  connectionsOut?: number | null;
  connectionsUnknown?: number | null;
};

/** A row of the `process_facets` stream. */
export type FacetChange = {
  process: string;
  observedAt: string;
  tick: number;
  facet: string;
  entity: string;
  operation: "added" | "removed";
  resource: ProcessDescriptor;
};

export type ProcessTraceRows = { nodes: ProcessNodeRow[]; samples: ProcessSampleRow[] };

/**
 * The most samples kept of one process: an hour at one a second. Older ones of
 * that process are dropped, so a quiet process always keeps its own.
 */
export const SAMPLE_HISTORY = 3600;

/** A point of a capture: a sampling tick and when it was taken, in epoch milliseconds. */
export type SampleMark = { tick: number; at: number };

type Usage = { samples: ProcessSampleRow[]; peakCpu: number | null; peakRss: number };

function sampleRow(metric: ProcessMetric, pid: number): ProcessSampleRow {
  const connections = [metric.connectionsIn, metric.connectionsOut, metric.connectionsUnknown];
  return {
    key: metric.entity,
    pid,
    sampledAt: metric.observedAt,
    tick: metric.tick,
    rssBytes: metric.rssBytes,
    memoryPercent: metric.memoryPercent,
    cpuPercent: metric.cpuPercent,
    ...(metric.diskReadBytes != null ? { diskReadBytes: metric.diskReadBytes } : {}),
    ...(metric.diskWriteBytes != null ? { diskWriteBytes: metric.diskWriteBytes } : {}),
    ...(metric.openFiles != null ? { openFiles: metric.openFiles } : {}),
    ...(metric.receivingSockets != null ? { ports: metric.receivingSockets, sockets: metric.receivingSockets } : {}),
    ...(connections.every((count) => count != null) ? { connections: connections.reduce<number>((sum, count) => sum + count!, 0) } : {}),
  };
}

/**
 * Puts sample among its process's samples in tick order, keeping the newest
 * SAMPLE_HISTORY; one whose tick is held is already there.
 */
function insert(samples: ProcessSampleRow[], sample: ProcessSampleRow) {
  let index = 0;
  for (let end = samples.length; index < end; ) {
    const middle = (index + end) >> 1;
    if (samples[middle]!.tick < sample.tick) index = middle + 1;
    else end = middle;
  }
  if (samples[index]?.tick === sample.tick) return;
  if (samples.length >= SAMPLE_HISTORY) {
    if (index === 0) return;
    samples.shift();
    index--;
  }
  samples.splice(index, 0, sample);
}

// The row's peaks cover samples no longer held or never read, but a running
// capture writes them behind its metrics, so the higher of the two is the peak.
function highest(recorded: number | null | undefined, read: number | null | undefined): number | undefined {
  if (recorded == null) return read ?? undefined;
  return read == null ? recorded : Math.max(recorded, read);
}

// A process none of whose samples are read gets no readings, only what its row holds.
function nodeRow({ peakCpuPercent, peakRssBytes, ...identity }: ProcessIdentity, usage: Usage | undefined): ProcessNodeRow {
  const latest = usage?.samples.at(-1);
  const peakCpu = highest(peakCpuPercent, usage?.peakCpu);
  const peakRss = highest(peakRssBytes, usage?.peakRss);
  return {
    ...identity,
    status: identity.exitedAt ? "exited" : "running",
    isRoot: !identity.parentKey,
    lastSeenAt: latest?.sampledAt ?? identity.firstObservedAt,
    ...(latest ? { cpuPercent: latest.cpuPercent ?? null, rssBytes: latest.rssBytes } : {}),
    ...(peakCpu !== undefined ? { peakCpuPercent: peakCpu } : {}),
    ...(peakRss !== undefined ? { peakRssBytes: peakRss } : {}),
  };
}

/** A process capture's rows, gathered as they are read, as the process views take them. */
export class ProcessProjection {
  private identities = new Map<string, ProcessIdentity>();
  private usage = new Map<string, Usage>();
  private held = new Map<string, Map<string, FacetChange>>();
  private pending: FacetChange[] = [];
  private tick = 0;
  private tickAt = 0;

  /** The highest tick a sample has been added of, and when it was taken; 0 before the first. */
  get newest(): SampleMark {
    return { tick: this.tick, at: this.tickAt };
  }

  /**
   * Whether reading back from `oldest`, the oldest sample read, to `held` could
   * change nothing: every process ran only up to `held` or only since `oldest`,
   * or already holds a full history no older than it.
   */
  covers(oldest: ProcessMetric, held: SampleMark): boolean {
    return [...this.identities.values()].every(({ key, firstObservedAt, exitedAt }) => {
      if (exitedAt && Date.parse(exitedAt) <= held.at) return true;
      if (Date.parse(firstObservedAt) > Date.parse(oldest.observedAt)) return true;
      const samples = this.usage.get(key)?.samples ?? [];
      return samples.length >= SAMPLE_HISTORY && samples[0]!.tick >= oldest.tick;
    });
  }

  addIdentities(rows: ProcessIdentity[]) {
    for (const row of rows) this.identities.set(row.key, row);
  }

  /** Whether some metric names a process the tree rows read so far do not hold. */
  hasUnknown(metrics: ProcessMetric[]): boolean {
    return metrics.some((metric) => !this.identities.has(metric.entity));
  }

  /** Whether some process has no sample yet. */
  missingSamples(): boolean {
    return [...this.identities.keys()].some((key) => !this.usage.has(key));
  }

  /** Whether every process holds all the samples it can, so older ones would add nothing. */
  full(): boolean {
    return this.identities.size > 0 && [...this.identities.keys()].every((key) => (this.usage.get(key)?.samples.length ?? 0) >= SAMPLE_HISTORY);
  }

  addMetrics(metrics: ProcessMetric[]) {
    for (const metric of metrics) {
      const identity = this.identities.get(metric.entity);
      if (!identity) throw new Error(`Metrics reference unknown process ${metric.entity}`);
      let usage = this.usage.get(metric.entity);
      if (!usage) this.usage.set(metric.entity, (usage = { samples: [], peakCpu: null, peakRss: 0 }));
      usage.peakRss = Math.max(usage.peakRss, metric.rssBytes);
      if (metric.cpuPercent !== null) usage.peakCpu = Math.max(usage.peakCpu ?? 0, metric.cpuPercent);
      insert(usage.samples, sampleRow(metric, identity.pid));
      if (metric.tick > this.tick) {
        this.tick = metric.tick;
        this.tickAt = Date.parse(metric.observedAt);
      }
    }
  }

  addFacetChanges(changes: FacetChange[]) {
    for (const change of changes) this.pending.push(change);
  }

  /** Takes `facets`, everything held as a stream frame reports it, in place of what was held. */
  replaceFacets(facets: FacetChange[]) {
    this.held.clear();
    this.pending = [...facets];
  }

  /** `facets: false` leaves out the facet lists, for while not all changes are read. */
  snapshot({ facets = true }: { facets?: boolean } = {}): ProcessTraceRows {
    this.applyFacets();
    const nodes = [...this.identities.values()].map((identity) => nodeRow(identity, this.usage.get(identity.key)));
    const samples: ProcessSampleRow[] = [];
    for (const [key, usage] of this.usage) {
      for (let i = 0; i < usage.samples.length - 1; i++) samples.push(usage.samples[i]!);
      const latest = usage.samples.at(-1)!;
      samples.push(facets ? this.withFacetLists(key, latest) : latest);
    }
    return { nodes, samples };
  }

  // A change is applied only once a sample of its tick is held, so a list never runs ahead of its count.
  private applyFacets() {
    const later: FacetChange[] = [];
    for (const change of this.pending) {
      if (change.tick > this.tick) {
        later.push(change);
        continue;
      }
      let held = this.held.get(change.process);
      if (!held) this.held.set(change.process, (held = new Map()));
      const key = `${change.facet}/${change.entity}`;
      if (change.operation === "added") held.set(key, change);
      else if (change.operation === "removed") held.delete(key);
      else throw new Error(`Unknown facet operation ${String(change.operation)}`);
    }
    this.pending = later;
  }

  private withFacetLists(key: string, sample: ProcessSampleRow): ProcessSampleRow {
    const held = [...(this.held.get(key)?.values() ?? [])];
    const list = (...facets: string[]) => held.filter((change) => facets.includes(change.facet)).map((change) => change.resource);
    const sockets = sample.ports !== undefined ? list("sockets") : undefined;
    return {
      ...sample,
      ...(sample.openFiles !== undefined ? { openFileList: list("files") } : {}),
      ...(sockets ? { portList: sockets, socketList: sockets } : {}),
      ...(sample.connections !== undefined ? { connectionList: list("connection_in", "connection_out", "connection_unknown") } : {}),
    };
  }
}
