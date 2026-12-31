import { describe, expect, it } from "vitest";
import {
  ProcessProjection,
  SAMPLE_HISTORY,
  type FacetChange,
  type ProcessIdentity,
  type ProcessMetric,
} from "./process-trace-projection";

const at = (second: number) => new Date(Date.UTC(2026, 10, 8, 10, 0, second)).toISOString();

const identity = (key: string, extra: Partial<ProcessIdentity> = {}): ProcessIdentity => ({
  key,
  pid: 123,
  ppid: 1,
  name: key,
  command: key,
  startedAt: at(0),
  firstObservedAt: at(0),
  ...extra,
});

const metric = (entity: string, tick: number, extra: Partial<ProcessMetric> = {}): ProcessMetric => ({
  entity,
  tick,
  observedAt: at(tick),
  cpuPercent: null,
  rssBytes: 1024,
  memoryPercent: 0,
  ...extra,
});

const file: FacetChange = {
  process: "worker",
  observedAt: at(1),
  tick: 1,
  facet: "files",
  entity: "config",
  operation: "added",
  resource: { fd: "3", type: "REG", name: "config.yaml" },
};

describe("ProcessProjection", () => {
  it("joins metrics to the identity and applies file removals independently of sockets", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker")]);
    projection.addMetrics([metric("worker", 2, { openFiles: 0, receivingSockets: 1, connectionsIn: 0, connectionsOut: 0, connectionsUnknown: 0 })]);
    projection.addFacetChanges([
      file,
      { ...file, facet: "sockets", entity: "listener", resource: { fd: "4", type: "IPv4", name: "localhost:8080" } },
      { ...file, operation: "removed", tick: 2 },
    ]);

    const { nodes, samples } = projection.snapshot();

    expect(nodes).toEqual([expect.objectContaining({ key: "worker", status: "running", isRoot: true, rssBytes: 1024, cpuPercent: null, lastSeenAt: at(2) })]);
    expect(samples).toEqual([expect.objectContaining({ key: "worker", pid: 123, openFiles: 0, openFileList: [], ports: 1, portList: [expect.objectContaining({ fd: "4" })], connections: 0 })]);
  });

  it("rejects metrics without a recorded identity", () => {
    expect(() => new ProcessProjection().addMetrics([metric("unknown", 1)])).toThrow(/unknown process/);
  });

  it("rejects a facet change with an unknown operation", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker")]);
    projection.addMetrics([metric("worker", 1)]);
    projection.addFacetChanges([{ ...file, operation: "moved" as FacetChange["operation"] }]);
    expect(() => projection.snapshot()).toThrow(/Unknown facet operation moved/);
  });

  it("holds back a facet change until a sample of its tick has arrived", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker")]);
    projection.addMetrics([metric("worker", 1, { openFiles: 0 })]);
    projection.addFacetChanges([{ ...file, tick: 2 }]);
    expect(projection.snapshot().samples[0]!.openFileList).toEqual([]);

    projection.addMetrics([metric("worker", 2, { openFiles: 1 })]);
    expect(projection.snapshot().samples.at(-1)!.openFileList).toEqual([file.resource]);
  });

  it("replaces an identity that is recorded again, as an exit is", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker")]);
    projection.addIdentities([identity("worker", { exitedAt: at(9) })]);
    expect(projection.snapshot().nodes).toEqual([expect.objectContaining({ status: "exited", exitedAt: at(9) })]);
  });

  it("merges a row recorded again by its key, whatever changed in it", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker", { peakRssBytes: 10 }), identity("other")]);
    projection.addIdentities([identity("worker", { peakRssBytes: 90 })]);
    projection.addIdentities([identity("worker", { peakRssBytes: 90, exitedAt: at(9) })]);
    const { nodes } = projection.snapshot();
    expect(nodes.map((node) => node.key)).toEqual(["worker", "other"]);
    expect(nodes[0]).toMatchObject({ status: "exited", peakRssBytes: 90 });
  });

  it("derives peaks from every sample it was given", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker")]);
    projection.addMetrics([metric("worker", 1, { cpuPercent: 80, rssBytes: 4096 }), metric("worker", 2, { cpuPercent: 10, rssBytes: 512 })]);
    expect(projection.snapshot().nodes[0]).toMatchObject({ cpuPercent: 10, rssBytes: 512, peakCpuPercent: 80, peakRssBytes: 4096 });
  });

  it("takes the peaks of the identity row over lower ones of the samples read", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker", { peakCpuPercent: 350, peakRssBytes: 1 << 30 })]);
    projection.addMetrics([metric("worker", 1, { cpuPercent: 80, rssBytes: 4096 })]);
    expect(projection.snapshot().nodes[0]).toMatchObject({ peakCpuPercent: 350, peakRssBytes: 1 << 30 });
  });

  it("never shows a peak below a sample it has read, as a running capture's row can lag", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker", { peakCpuPercent: 20, peakRssBytes: 1000 })]);
    projection.addMetrics([metric("worker", 1, { cpuPercent: 80, rssBytes: 4096 })]);
    expect(projection.snapshot().nodes[0]).toMatchObject({ peakCpuPercent: 80, peakRssBytes: 4096 });
  });

  it("ignores a sample it already holds and orders an older one before the newer", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker")]);
    projection.addMetrics([metric("worker", 3, { rssBytes: 30 })]);
    projection.addMetrics([metric("worker", 1, { rssBytes: 10 }), metric("worker", 2, { rssBytes: 20 }), metric("worker", 3, { rssBytes: 30 })]);
    const { nodes, samples } = projection.snapshot();
    expect(samples.map((sample) => sample.tick)).toEqual([1, 2, 3]);
    expect(nodes[0]).toMatchObject({ rssBytes: 30, lastSeenAt: at(3) });
  });

  it("keeps a bounded history per process, so a long run never costs a quiet process its latest values", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("short"), identity("long")]);
    projection.addMetrics([metric("short", 1, { rssBytes: 7 })]);
    projection.addMetrics(Array.from({ length: SAMPLE_HISTORY + 50 }, (_, i) => metric("long", i + 2)));
    const { nodes, samples } = projection.snapshot();
    expect(nodes.find((node) => node.key === "short")).toMatchObject({ rssBytes: 7 });
    expect(samples.filter((sample) => sample.key === "long")).toHaveLength(SAMPLE_HISTORY);
    expect(samples.filter((sample) => sample.key === "long").at(-1)!.tick).toBe(SAMPLE_HISTORY + 51);
  });

  it("makes nothing up for a process whose samples are not read: only the row's own peaks", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("recorded", { exitedAt: at(2), peakCpuPercent: 40, peakRssBytes: 2048 }), identity("unrecorded", { exitedAt: at(2) })]);
    const { nodes } = projection.snapshot();
    expect(nodes[0]).toMatchObject({ peakCpuPercent: 40, peakRssBytes: 2048 });
    for (const node of nodes) {
      expect(node).not.toHaveProperty("rssBytes");
      expect(node).not.toHaveProperty("cpuPercent");
    }
    expect(nodes[1]).not.toHaveProperty("peakRssBytes");
    expect(nodes[1]).not.toHaveProperty("peakCpuPercent");
  });

  it("shows facet counts but no lists while the facets are not all read", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker")]);
    projection.addMetrics([metric("worker", 1, { openFiles: 1 })]);
    projection.addFacetChanges([file]);
    const [sample] = projection.snapshot({ facets: false }).samples;
    expect(sample).toMatchObject({ openFiles: 1 });
    expect(sample).not.toHaveProperty("openFileList");
  });

  it("drops an older sample of a process whose history is full, and says when all are", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker")]);
    expect(projection.full()).toBe(false);
    projection.addMetrics(Array.from({ length: SAMPLE_HISTORY }, (_, i) => metric("worker", i + 10)));
    expect(projection.full()).toBe(true);
    projection.addMetrics([metric("worker", 1, { rssBytes: 1 << 20 })]);
    const { nodes, samples } = projection.snapshot();
    expect(samples[0]!.tick).toBe(10);
    expect(samples).toHaveLength(SAMPLE_HISTORY);
    expect(nodes[0]!.peakRssBytes).toBe(1 << 20);
  });

  it("says when a process has no sample yet", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker")]);
    expect(projection.missingSamples()).toBe(true);
    projection.addMetrics([metric("worker", 1)]);
    expect(projection.missingSamples()).toBe(false);
  });

  it("takes the held facets of a stream frame as the whole truth", () => {
    const projection = new ProcessProjection();
    projection.addIdentities([identity("worker")]);
    projection.addMetrics([metric("worker", 1, { openFiles: 1 })]);
    projection.replaceFacets([file]);
    projection.replaceFacets([{ ...file, entity: "other", resource: { fd: "9", type: "REG", name: "other.log" } }]);
    expect(projection.snapshot().samples[0]!.openFileList).toEqual([{ fd: "9", type: "REG", name: "other.log" }]);
  });
});
