import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EventSourceProvider } from "../../hooks/event-source-provider";
import type { ProcessTraceRefs } from "./process-trace-client";
import { useProcessTrace, type UseProcessTraceOptions } from "./use-process-trace";

type Stored = { seq: number; row: Record<string, unknown> };

/** A process capture's streams served as traceserve serves them: a seq read and NDJSON windows. */
function traceStore() {
  const streams = new Map<string, Stored[]>();
  const requests: { path: string; query: URLSearchParams; method: string; body?: string }[] = [];
  const failing = new Set<string>();
  const high = new Map<string, number>();
  // The most records one export of a stream answers; more are refused as the recorder refuses them.
  const capacity = new Map<string, number>();
  const append = (stream: string, ...rows: Record<string, unknown>[]) => {
    const stored = streams.get(stream) ?? [];
    for (const row of rows) {
      const seq = (high.get(stream) ?? 0) + 1;
      high.set(stream, seq);
      stored.push({ seq, row });
    }
    streams.set(stream, stored);
  };
  // Bounds are found by search: a long trace is read in many windows.
  const upTo = (stored: Stored[], seq: number) => {
    let low = 0;
    let end = stored.length;
    while (low < end) {
      const middle = (low + end) >> 1;
      if (stored[middle]!.seq <= seq) low = middle + 1;
      else end = middle;
    }
    return low;
  };
  /** Records row again as an OnConflictReplace stream does: the old seq is dropped, the row gets a new one. */
  const replace = (stream: string, key: string, row: Record<string, unknown>) => {
    streams.set(stream, (streams.get(stream) ?? []).filter((stored) => stored.row.key !== key));
    append(stream, row);
  };
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url, "http://store");
    requests.push({ path: pathname, query: searchParams, method: init?.method ?? "GET", ...(init?.body ? { body: String(init.body) } : {}) });
    const stream = searchParams.get("stream") ?? "";
    if (failing.has(stream)) return new Response("store is gone", { status: 500 });
    if (pathname.endsWith("/seq")) return Response.json({ seq: high.get(stream) ?? 0 });
    if (pathname.endsWith("/checkpoint")) return new Response("");
    const after = Number(searchParams.get("afterSeq") ?? 0);
    const to = Number(searchParams.get("toSeq") ?? 0) || Infinity;
    const stored = streams.get(stream) ?? [];
    const rows = stored.slice(upTo(stored, after), upTo(stored, to));
    const most = capacity.get(stream) ?? Infinity;
    if (rows.length > most) {
      const fits = rows[most - 1]?.seq;
      return Response.json({ code: "window_too_large", error: "the window's records exceed one answer", ...(fits ? { toSeq: fits } : {}) }, { status: 413 });
    }
    return new Response(rows.map((stored) => JSON.stringify(stored.row)).join("\n"));
  });
  /** The seq windows read of stream, in order. */
  const windows = (stream: string) =>
    requests
      .filter((r) => r.path.endsWith("/export") && r.query.get("stream") === stream)
      .map((r) => [Number(r.query.get("afterSeq") ?? 0), Number(r.query.get("toSeq"))]);
  return { append, replace, fetch, requests, failing, windows, capacity };
}

const refs: ProcessTraceRefs = {
  tree: { kind: "process", stream: "tree" },
  samples: { kind: "process_metrics", stream: "metrics" },
  facets: { kind: "process_facets", stream: "facets" },
};

const at = (tick: number) => new Date(Date.UTC(2026, 10, 8, 10, 0, tick)).toISOString();
const identity = (key: string, pid = 10) => ({ key, pid, ppid: 1, name: key, command: `${key} --run`, startedAt: at(0), firstObservedAt: at(0) });
const metric = (entity: string, tick: number, rssBytes = tick) => ({ entity, tick, observedAt: at(tick), cpuPercent: 1, rssBytes, memoryPercent: 1 });

class Source extends EventTarget {
  static instances: Source[] = [];
  close = vi.fn();
  readyState = 1;
  onopen = null;
  onmessage = null;
  onerror = null;
  constructor(readonly url: string) {
    super();
    Source.instances.push(this);
  }
  send(data: unknown, id = "") {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(data), lastEventId: id }));
  }
}

const open = (url: string) => new Source(url);
const wrapper = ({ children }: { children: ReactNode }) => createElement(EventSourceProvider, { value: open }, children);

function watch(store: ReturnType<typeof traceStore>, options: Partial<UseProcessTraceOptions> = {}) {
  const initialProps: UseProcessTraceOptions = { mount: "/recordings/1", refs, done: true, follow: "poll", pollIntervalMs: 10, fetch: store.fetch, ...options };
  return renderHook((props: UseProcessTraceOptions) => useProcessTrace(props), { initialProps, wrapper });
}

const pause = (ms = 40) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));

function seeded() {
  const store = traceStore();
  store.append("tree", identity("worker"));
  store.append("metrics", metric("worker", 1, 100));
  return store;
}

afterEach(() => {
  Source.instances = [];
});

describe("useProcessTrace", () => {
  it("answers an empty trace with no processes and no error", async () => {
    const store = traceStore();
    const { result } = watch(store);
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ nodes: [], samples: [], stacks: [], goprof: [] });
    expect(result.current.error).toBeUndefined();
  });

  it("fetches nothing without a mount or refs", async () => {
    const store = traceStore();
    const { result } = watch(store, { mount: undefined });
    await pause();
    expect(store.fetch).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
  });

  it("reads a finished trace once", async () => {
    const store = seeded();
    const { result } = watch(store);
    await waitFor(() => expect(result.current.nodes).toHaveLength(1));
    const reads = store.requests.length;
    await pause();
    expect(store.requests).toHaveLength(reads);
  });

  it("gives every process its latest values beyond 2,000 samples, in bounded windows that never overlap", async () => {
    const store = traceStore();
    store.append("tree", identity("early"), identity("late", 11));
    store.append("metrics", metric("early", 1, 777));
    store.append("metrics", ...Array.from({ length: 4500 }, (_, i) => metric("late", i + 2)));
    const { result } = watch(store);
    await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(777));
    expect(result.current.nodes.map((node) => [node.key, node.rssBytes])).toEqual([["early", 777], ["late", 4501]]);
    expect(store.windows("metrics")).toEqual([[2501, 4501], [501, 2501], [0, 501]]);
  });

  it("reads the tree in pages of at most 200 rows", async () => {
    const store = traceStore();
    store.append("tree", ...Array.from({ length: 450 }, (_, i) => identity(`p${i}`, i + 10)));
    const { result } = watch(store);
    await waitFor(() => expect(result.current.nodes).toHaveLength(450));
    expect(store.windows("tree")).toEqual([[0, 200], [200, 400], [400, 450]]);
  });

  it("calls a process of a finished trace that recorded no exit ended, not running", async () => {
    const store = seeded();
    const { result, rerender } = watch(store, { done: false });
    await waitFor(() => expect(result.current.nodes[0]?.status).toBe("running"));
    rerender({ mount: "/recordings/1", refs, done: true, follow: "poll", pollIntervalMs: 10, fetch: store.fetch });
    await waitFor(() => expect(result.current.nodes[0]?.status).toBe("ended"));
  });

  describe("a change of trace, session or transport", () => {
    const other: ProcessTraceRefs = { tree: { kind: "process", stream: "tree-2" }, samples: { kind: "process_metrics", stream: "metrics-2" }, facets: { kind: "process_facets", stream: "facets-2" } };

    /** A live trace whose checkpoint is held back until released, and a finished one to switch to. */
    async function checkpointing(answer: () => Response) {
      const store = seeded();
      store.append("tree-2", identity("builder"));
      store.append("metrics-2", metric("builder", 1));
      const serve = store.fetch.getMockImplementation()!;
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      store.fetch.mockImplementation(async (url, init) => {
        if (init?.method !== "POST") return serve(url, init);
        await gate;
        return answer();
      });
      const view = watch(store, { done: false, sessions: { samples: "p-1" } });
      await waitFor(() => expect(view.result.current.nodes).toHaveLength(1));
      let posted: Promise<void> | undefined;
      act(() => {
        posted = view.result.current.onRefreshFacets!("worker");
      });
      expect(view.result.current.refreshing).toBe(true);
      const next = { mount: "/recordings/2", refs: other, follow: "poll" as const, fetch: store.fetch, sessions: { samples: "p-2" } };
      const switchAndRelease = async (done: boolean) => {
        view.rerender({ ...next, done });
        await waitFor(() => expect(view.result.current.nodes.map((node) => node.key)).toEqual(["builder"]));
        const reads = store.requests.length;
        await act(async () => {
          release();
          await posted;
        });
        await pause();
        return reads;
      };
      return { ...view, store, switchAndRelease };
    }

    it("keeps the finished trace shown when a checkpoint of the one before it completes", async () => {
      const { result, store, switchAndRelease } = await checkpointing(() => new Response(""));
      const reads = await switchAndRelease(true);
      expect(result.current.nodes.map((node) => node.key)).toEqual(["builder"]);
      expect(store.requests.slice(reads).filter((r) => r.query.get("stream") === "metrics")).toEqual([]);
    });

    it("shows a checkpoint's progress and failure only for the trace and session that asked", async () => {
      const { result, switchAndRelease } = await checkpointing(() => new Response("permission denied", { status: 403 }));
      await switchAndRelease(false);
      expect(result.current.refreshing).toBe(false);
      expect(result.current.refreshError).toBeUndefined();
    });

    it("uses a fetch or URL builder that the host adds or takes away, without reading again", async () => {
      const store = seeded();
      const { result, rerender } = watch(store, { done: false });
      await waitFor(() => expect(result.current.nodes).toHaveLength(1));

      const buildUrl = vi.fn((path: string, query: URLSearchParams) => `/built/${path}?${query}`);
      const options = { mount: "/recordings/1", refs, done: false, follow: "poll" as const, pollIntervalMs: 10 };
      rerender({ ...options, fetch: store.fetch, buildUrl });
      await waitFor(() => expect(store.requests.at(-1)?.path).toMatch(/^\/built\//));

      vi.stubGlobal("fetch", store.fetch);
      store.append("metrics", metric("worker", 2, 200));
      rerender(options);
      await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(200));
      await waitFor(() => expect(store.requests.at(-1)?.path).toMatch(/^\/recordings\/1\//));
      expect(result.current.error).toBeUndefined();
      expect(store.windows("metrics")).toEqual([[0, 1], [1, 2]]);
      vi.unstubAllGlobals();
    });
  });

  describe("refused windows", () => {
    it("reads a window too large for one answer in the parts that fit, forwards and backwards, in order", async () => {
      const store = traceStore();
      store.append("tree", identity("early"), identity("late", 11));
      store.append("metrics", metric("early", 1, 777));
      store.append("metrics", ...Array.from({ length: 4500 }, (_, i) => metric("late", i + 2)));
      store.capacity.set("metrics", 800);
      store.capacity.set("tree", 1);
      const { result } = watch(store);
      await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(777));
      expect(result.current.error).toBeUndefined();
      const ticks = result.current.samples.filter((sample) => sample.key === "late").map((sample) => sample.tick);
      expect(ticks).toEqual(Array.from({ length: 3600 }, (_, i) => i + 902));
      expect(store.windows("tree")).toEqual([[0, 2], [0, 1], [1, 2]]);
      expect(store.windows("metrics").slice(0, 6)).toEqual([
        [2501, 4501], [2501, 3301],
        [3301, 4501], [3301, 4101],
        [4101, 4501],
        [501, 2501],
      ]);
    });

    it("says that a record alone does not fit, offers a retry, and asks no further", async () => {
      const store = seeded();
      store.capacity.set("metrics", 0);
      const { result } = watch(store);
      await waitFor(() => expect(result.current.error).toMatch(/metrics.*record after seq 0 alone does not fit one answer/));
      expect(result.current.retry).toBeDefined();
      const reads = store.requests.length;
      await pause();
      expect(store.requests).toHaveLength(reads);

      store.capacity.delete("metrics");
      act(() => result.current.retry!());
      await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(100));
    });

    it("gives up on a server that refuses the part it said would fit", async () => {
      const store = seeded();
      store.append("metrics", ...Array.from({ length: 9 }, (_, i) => metric("worker", i + 2)));
      const serve = store.fetch.getMockImplementation()!;
      let refusals = 0;
      store.fetch.mockImplementation(async (url, init) => {
        const query = new URL(url, "http://store").searchParams;
        if (!url.includes("/export") || query.get("stream") !== "metrics") return serve(url, init);
        refusals++;
        return Response.json({ code: "window_too_large", error: "still too large", toSeq: Number(query.get("toSeq")) - 1 }, { status: 413 });
      });
      const { result } = watch(store);
      await waitFor(() => expect(result.current.error).toMatch(/413.*still too large/));
      expect(refusals).toBe(2);
    });

    it("shows what a JSON refusal says, not its JSON", async () => {
      const store = seeded();
      store.fetch.mockImplementation(async () => Response.json({ code: "recording_not_found", error: "recording expired or missing" }, { status: 404 }));
      const { result } = watch(store);
      await waitFor(() => expect(result.current.error).toBe("read process_metrics stream failed (404): recording expired or missing"));
    });
  });

  describe("history", () => {
    const PROCESSES = 100;
    const TICKS = 1800;
    /** 90 pages of samples: every tick of 100 processes, of which `gone` exited after the first. */
    function long() {
      const store = traceStore();
      const workers = Array.from({ length: PROCESSES }, (_, i) => `w${i}`);
      store.append("tree", ...workers.map((key, i) => identity(key, i + 10)), { ...identity("gone", 5), exitedAt: at(1), peakRssBytes: 999 });
      store.append("metrics", metric("gone", 1, 7));
      for (let tick = 1; tick <= TICKS; tick++) store.append("metrics", ...workers.map((key) => metric(key, tick)));
      return store;
    }

    /** Holds back every older page of samples until released. */
    function gated(store: ReturnType<typeof traceStore>, holds: (url: URL) => boolean) {
      const serve = store.fetch.getMockImplementation()!;
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      store.fetch.mockImplementation(async (url, init) => {
        const answer = await serve(url, init);
        if (holds(new URL(url, "http://store"))) await gate;
        return answer;
      });
      return release;
    }

    const older = (url: URL) =>
      url.pathname.endsWith("/export") && url.searchParams.get("stream") === "metrics" && Number(url.searchParams.get("toSeq")) < PROCESSES * TICKS;

    it("shows the newest page of 90 at once, then reads back to the start", async () => {
      const store = long();
      const release = gated(store, older);
      const { result } = watch(store);
      await waitFor(() => expect(result.current.nodes).toHaveLength(PROCESSES + 1));
      expect(result.current.loading).toBe(false);
      expect(result.current.loadingHistory).toBe(true);
      expect(result.current.nodes.find((node) => node.key === "w0")?.rssBytes).toBe(TICKS);
      expect(result.current.nodes.find((node) => node.key === "gone")).toMatchObject({ status: "exited", peakRssBytes: 999 });
      expect(result.current.nodes.find((node) => node.key === "gone")?.rssBytes).toBeUndefined();
      expect(store.requests.map((r) => `${r.path.split("/").slice(-2).join("/")} ${r.query.get("stream")}`).slice(0, 5)).toEqual([
        "process_metrics/seq metrics",
        "process/seq tree",
        "process_facets/seq facets",
        "process/export tree",
        "process_metrics/export metrics",
      ]);

      release();
      await waitFor(() => expect(result.current.loadingHistory).toBe(false), { timeout: 20_000 });
      const windows = store.windows("metrics");
      expect(windows).toHaveLength(91);
      expect(windows[0]).toEqual([PROCESSES * TICKS + 1 - 2000, PROCESSES * TICKS + 1]);
      expect(windows.every(([after], i) => i === 0 || windows[i]![1] === windows[i - 1]![0] && after! < windows[i - 1]![0]!)).toBe(true);
      expect(windows.at(-1)).toEqual([0, 1]);
      const ticks = result.current.samples.filter((sample) => sample.key === "w42").map((sample) => sample.tick);
      expect(ticks).toEqual(Array.from({ length: TICKS }, (_, i) => i + 1));
      expect(result.current.nodes.find((node) => node.key === "gone")?.rssBytes).toBe(7);
    }, 40_000);

    it("reads a new sample before the next older page", async () => {
      const store = traceStore();
      store.append("tree", identity("worker"), identity("other", 11));
      store.append("metrics", metric("other", 1, 5));
      store.append("metrics", ...Array.from({ length: 5999 }, (_, i) => metric("worker", i + 2)));
      const release = gated(store, (url) => url.searchParams.get("toSeq") === "4000");
      const { result } = watch(store, { done: false });
      await waitFor(() => expect(result.current.nodes).toHaveLength(2));
      store.append("metrics", metric("worker", 6001, 123));
      await pause();
      const before = store.requests.length;
      release();
      await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(123));
      await waitFor(() => expect(result.current.loadingHistory).toBe(false));
      const after = store.requests.slice(before).filter((r) => r.query.get("stream") === "metrics");
      expect(after[0]?.path).toMatch(/seq$/);
      expect(store.windows("metrics")).toContainEqual([6000, 6001]);
      expect(result.current.nodes.find((node) => node.key === "other")?.rssBytes).toBe(5);
      const ticks = result.current.samples.filter((sample) => sample.key === "worker").map((sample) => sample.tick);
      expect(ticks).toEqual([...ticks].sort((a, b) => a - b));
      expect(ticks.at(-1)).toBe(6001);
    });

    it("keeps what it has when an older page fails, says so, and retries from there", async () => {
      const store = traceStore();
      store.append("tree", identity("early"), identity("late", 11));
      store.append("metrics", metric("early", 1, 777));
      store.append("metrics", ...Array.from({ length: 4500 }, (_, i) => metric("late", i + 2)));
      const serve = store.fetch.getMockImplementation()!;
      let broken = true;
      store.fetch.mockImplementation(async (url, init) =>
        broken && url.includes("toSeq=2501") ? new Response("disk error", { status: 500 }) : serve(url, init));
      const { result } = watch(store);
      await waitFor(() => expect(result.current.error).toMatch(/disk error/));
      expect(result.current.nodes).toHaveLength(2);
      expect(result.current.nodes[1]?.rssBytes).toBe(4501);
      expect(result.current.loadingHistory).toBe(false);

      broken = false;
      act(() => result.current.retry!());
      await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(777));
      expect(result.current.error).toBeUndefined();
      expect(result.current.retry).toBeUndefined();
      expect(store.windows("metrics")).toEqual([[2501, 4501], [501, 2501], [0, 501]]);
    });

    it("shows the view before the facets are read, and their lists only once they all are", async () => {
      const store = seeded();
      store.append("metrics", { ...metric("worker", 2), openFiles: 1 });
      const resource = { fd: "3", type: "REG", name: "config.yaml" };
      store.append("facets", { process: "worker", observedAt: at(1), tick: 1, facet: "files", entity: "config", operation: "added", resource });
      const release = gated(store, (url) => url.pathname.endsWith("/export") && url.searchParams.get("stream") === "facets");
      const { result } = watch(store);
      await waitFor(() => expect(result.current.nodes).toHaveLength(1));
      expect(result.current.samples.at(-1)).not.toHaveProperty("openFileList");
      release();
      await waitFor(() => expect(result.current.samples.at(-1)?.openFileList).toEqual([resource]));
      expect(result.current.loadingHistory).toBe(false);
    });

    it("stops reading older pages when unmounted", async () => {
      const store = traceStore();
      store.append("tree", identity("worker"), identity("other", 11));
      store.append("metrics", ...Array.from({ length: 6000 }, (_, i) => metric("worker", i + 1)));
      const release = gated(store, (url) => url.searchParams.get("toSeq") === "4000");
      const { result, unmount } = watch(store);
      await waitFor(() => expect(result.current.nodes).toHaveLength(2));
      unmount();
      const reads = store.requests.length;
      release();
      await pause();
      expect(store.requests).toHaveLength(reads);
    });
  });

  it("offers a retry for a finished trace whose read failed, and none while polls recover it", async () => {
    const store = seeded();
    store.failing.add("metrics");
    const live = watch(store, { done: false });
    await waitFor(() => expect(live.result.current.error).toBeDefined());
    expect(live.result.current.retry).toBeUndefined();
    live.unmount();

    const { result } = watch(store);
    await waitFor(() => expect(result.current.retry).toBeDefined());
    store.failing.delete("metrics");
    act(() => result.current.retry!());
    await waitFor(() => expect(result.current.nodes).toHaveLength(1));
    expect(result.current.error).toBeUndefined();
  });

  it("stays inside the window a ref names", async () => {
    const store = seeded();
    store.append("metrics", metric("worker", 2, 200), metric("worker", 3, 300));
    const { result } = watch(store, { refs: { ...refs, samples: { ...refs.samples, afterSeq: 1, toSeq: 2 } } });
    await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(200));
    expect(store.windows("metrics")).toEqual([[1, 2]]);
  });

  it("polls a live trace for the new seqs only, and reads once more when it ends", async () => {
    const store = seeded();
    const { result, rerender } = watch(store, { done: false });
    await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(100));

    store.append("metrics", metric("worker", 2, 200));
    await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(200));

    store.append("metrics", metric("worker", 3, 300));
    store.replace("tree", "worker", { ...identity("worker"), exitedAt: at(3) });
    rerender({ mount: "/recordings/1", refs, done: true, follow: "poll", pollIntervalMs: 10, fetch: store.fetch });
    await waitFor(() => expect(result.current.nodes[0]).toMatchObject({ rssBytes: 300, status: "exited" }));
    expect(store.windows("metrics")).toEqual([[0, 1], [1, 2], [2, 3]]);
    expect(result.current.samples.map((sample) => sample.tick)).toEqual([1, 2, 3]);

    const reads = store.requests.length;
    await pause();
    expect(store.requests).toHaveLength(reads);
  });

  it("reads further when a process was recorded again between the seq read and the window read", async () => {
    const store = seeded();
    const serve = store.fetch.getMockImplementation()!;
    let raced = false;
    store.fetch.mockImplementation(async (url, init) => {
      if (!raced && url.includes("/export") && url.includes("stream=tree")) {
        raced = true;
        store.replace("tree", "worker", { ...identity("worker"), exitedAt: at(1) });
      }
      return serve(url, init);
    });
    const { result } = watch(store);
    await waitFor(() => expect(result.current.nodes).toEqual([expect.objectContaining({ key: "worker", status: "exited" })]));
    expect(result.current.error).toBeUndefined();
  });

  it("reports metrics of a process the tree never recorded", async () => {
    const store = traceStore();
    store.append("metrics", metric("ghost", 1));
    const { result } = watch(store);
    await waitFor(() => expect(result.current.error).toMatch(/unknown process ghost/));
    expect(result.current.loading).toBe(false);
  });

  it("keeps the last good data while reads fail, and recovers", async () => {
    const store = seeded();
    const { result } = watch(store, { done: false });
    await waitFor(() => expect(result.current.nodes).toHaveLength(1));

    store.failing.add("metrics");
    await waitFor(() => expect(result.current.error).toMatch(/500.*store is gone/));
    expect(result.current.nodes).toHaveLength(1);

    store.failing.delete("metrics");
    store.append("metrics", metric("worker", 2, 200));
    await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(200));
    expect(result.current.error).toBeUndefined();
  });

  it("fails loudly when a stream goes back", async () => {
    const store = seeded();
    const { result } = watch(store, { done: false });
    await waitFor(() => expect(result.current.nodes).toHaveLength(1));
    const serve = store.fetch.getMockImplementation()!;
    store.fetch.mockImplementation(async (url, init) => (url.includes("/seq?stream=metrics") ? Response.json({ seq: 0 }) : serve(url, init)));
    await waitFor(() => expect(result.current.error).toMatch(/stream metrics went back from seq 1 to 0/));
  });

  it("stops reading when it is unmounted", async () => {
    const store = seeded();
    const { result, unmount } = watch(store, { done: false });
    await waitFor(() => expect(result.current.nodes).toHaveLength(1));
    unmount();
    const reads = store.requests.length;
    await pause();
    expect(store.requests).toHaveLength(reads);
  });

  it("starts over on another trace and shows nothing of the old one", async () => {
    const store = seeded();
    const { result, rerender } = watch(store);
    await waitFor(() => expect(result.current.nodes).toHaveLength(1));
    const other: ProcessTraceRefs = { tree: { kind: "process", stream: "tree-2" }, samples: { kind: "process_metrics", stream: "metrics-2" }, facets: { kind: "process_facets", stream: "facets-2" } };
    store.append("tree-2", identity("builder"));
    store.append("metrics-2", metric("builder", 1));
    rerender({ mount: "/recordings/2", refs: other, done: true, follow: "poll", fetch: store.fetch });
    expect(result.current.nodes).toEqual([]);
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.nodes.map((node) => node.key)).toEqual(["builder"]));
  });

  it("builds its URLs below the mount, or with the host's builder", async () => {
    const store = seeded();
    watch(store);
    await waitFor(() => expect(store.requests.length).toBeGreaterThan(0));
    expect(store.fetch.mock.calls[0]![0]).toBe("/recordings/1/api/v1/traces/process_metrics/seq?stream=metrics");

    const built = seeded();
    const buildUrl = (path: string, query: URLSearchParams) => `./recordings?id=1&trace=${encodeURIComponent(path)}&${query}`;
    const { result } = watch(built, { buildUrl });
    await waitFor(() => expect(built.fetch).toHaveBeenCalled());
    expect(built.fetch.mock.calls[0]![0]).toBe("./recordings?id=1&trace=api%2Fv1%2Ftraces%2Fprocess_metrics%2Fseq&stream=metrics");
    expect(result.current.goprofExportUrl).toBeUndefined();
  });

  it("names the pprof export of a trace with Go profiles", () => {
    const { result } = watch(traceStore(), { refs: { ...refs, goprof: { kind: "goprof", stream: "profiles" } } });
    expect(result.current.goprofExportUrl).toBe("/recordings/1/api/v1/traces/goprof/export?stream=profiles&format=pprof");
  });

  describe("checkpoints", () => {
    const stacked: ProcessTraceRefs = { ...refs, stacks: { kind: "stacks", stream: "stacks" } };
    const sessions = { stacks: "s-1", samples: "p-1" };

    it("offers none without sessions or for a finished trace", async () => {
      const store = seeded();
      const live = watch(store, { done: false, refs: stacked });
      expect(live.result.current.onCollectStack).toBeUndefined();
      expect(live.result.current.onRefreshFacets).toBeUndefined();
      const finished = watch(store, { done: true, refs: stacked, sessions });
      expect(finished.result.current.onCollectStack).toBeUndefined();
      expect(finished.result.current.onRefreshFacets).toBeUndefined();
    });

    it("reads the stacks of a selected process and posts a collection to the live session", async () => {
      const store = seeded();
      const { result } = watch(store, { done: false, refs: stacked, sessions, selectedKey: "worker" });
      await waitFor(() => expect(result.current.nodes).toHaveLength(1));
      store.append("stacks", { checkpointId: "c1", key: "worker" });
      await act(() => result.current.onCollectStack!("worker", "pprof"));
      await waitFor(() => expect(result.current.stacks).toEqual([{ checkpointId: "c1", key: "worker" }]));
      expect(store.requests.find((r) => r.method === "POST")).toMatchObject({
        path: "/recordings/1/api/v1/sessions/s-1/checkpoint",
        body: JSON.stringify({ key: "worker", transport: "pprof", reason: "manual" }),
      });
    });

    it("says why a refresh failed", async () => {
      const store = seeded();
      const serve = store.fetch.getMockImplementation()!;
      store.fetch.mockImplementation(async (url, init) => (init?.method === "POST" ? new Response("permission denied", { status: 403 }) : serve(url, init)));
      const { result } = watch(store, { done: false, sessions });
      await act(() => result.current.onRefreshFacets!("worker"));
      expect(result.current.refreshError).toBe("checkpoint failed (403): permission denied");
      expect(result.current.refreshing).toBe(false);
    });

    it("reads no stacks while no process is selected", async () => {
      const store = seeded();
      const { result } = watch(store, { refs: stacked });
      await waitFor(() => expect(result.current.nodes).toHaveLength(1));
      expect(store.requests.some((r) => r.query.get("stream") === "stacks")).toBe(false);
    });
  });

  describe("streaming", () => {
    const frame = (ticks: number[], identities = [identity("worker")]) => ({ identities, metrics: ticks.map((tick) => metric("worker", tick)), facets: [] });

    it("follows the live details and closes the stream on unmount", async () => {
      const store = traceStore();
      const { result, unmount } = watch(store, { done: false, follow: "stream" });
      const source = Source.instances[0]!;
      expect(source.url).toBe("/recordings/1/processes?follow=1&view=detail&stream=tree");
      expect(result.current.loading).toBe(true);
      act(() => source.send(frame([1])));
      act(() => source.send(frame([1, 2])));
      expect(result.current.samples.map((sample) => sample.tick)).toEqual([1, 2]);
      expect(result.current.nodes[0]).toMatchObject({ rssBytes: 2 });
      expect(store.fetch).not.toHaveBeenCalled();
      unmount();
      expect(source.close).toHaveBeenCalled();
    });

    it("reads the samples of a process that the stream's window no longer holds", async () => {
      const store = traceStore();
      store.append("tree", identity("worker"), identity("early", 11));
      store.append("metrics", metric("early", 1, 777), metric("worker", 2));
      const { result } = watch(store, { done: false, follow: "stream" });
      act(() => Source.instances[0]!.send(frame([2], [identity("worker"), identity("early", 11)])));
      await waitFor(() => expect(result.current.nodes.find((node) => node.key === "early")?.rssBytes).toBe(777));
    });

    it("closes the stream when the capture finishes and reads it once", async () => {
      const store = seeded();
      const { result, rerender } = watch(store, { done: false, follow: "stream" });
      const source = Source.instances[0]!;
      act(() => source.send(frame([1])));
      store.append("metrics", metric("worker", 2, 200));
      rerender({ mount: "/recordings/1", refs, done: true, follow: "stream", fetch: store.fetch });
      await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(200));
      expect(source.close).toHaveBeenCalled();
      expect(Source.instances).toHaveLength(1);
      expect(store.windows("metrics")).toEqual([[0, 2]]);
      expect(result.current.samples.map((sample) => sample.tick)).toEqual([1, 2]);
    });

    it("keeps the last frame while the stream fails", () => {
      const store = traceStore();
      const { result } = watch(store, { done: false, follow: "stream" });
      const source = Source.instances[0]!;
      act(() => source.send(frame([1])));
      act(() => {
        source.dispatchEvent(new Event("error"));
      });
      expect(result.current.error).toMatch(/Reconnecting/);
      expect(result.current.nodes).toHaveLength(1);
      act(() => {
        source.dispatchEvent(new Event("open"));
      });
      expect(result.current.error).toBeUndefined();
    });

    const fail = (source: Source, readyState = 2) => {
      source.readyState = readyState;
      act(() => {
        source.dispatchEvent(new Event("error"));
      });
    };

    it("offers a retry for a stream that stopped, and none for one that is reconnecting", () => {
      const store = traceStore();
      const { result } = watch(store, { done: false, follow: "stream" });
      act(() => Source.instances[0]!.send(frame([1])));
      fail(Source.instances[0]!, 0);
      expect(result.current.retry).toBeUndefined();
      fail(Source.instances[0]!);
      expect(result.current.error).toBe("Stream closed");
      expect(result.current.nodes).toHaveLength(1);
      act(() => result.current.retry!());
      expect(Source.instances).toHaveLength(2);
      expect(result.current.error).toBeUndefined();
      act(() => Source.instances[1]!.send(frame([1, 2])));
      expect(result.current.samples.map((sample) => sample.tick)).toEqual([1, 2]);
    });

    const stacked: ProcessTraceRefs = { ...refs, stacks: { kind: "stacks", stream: "stacks" } };

    it("offers a retry when the first read of followed stacks fails", async () => {
      const store = traceStore();
      store.append("stacks", { checkpointId: "c1", key: "worker" });
      store.failing.add("stacks");
      const { result } = watch(store, { done: false, follow: "stream", refs: stacked, selectedKey: "worker" });
      await waitFor(() => expect(result.current.retry).toBeDefined());
      store.failing.delete("stacks");
      act(() => result.current.retry!());
      await waitFor(() => expect(result.current.stacks).toHaveLength(1));
    });

    it("offers a retry when the follow of the stacks stops", async () => {
      const store = traceStore();
      store.append("stacks", { checkpointId: "c1", key: "worker" });
      const { result } = watch(store, { done: false, follow: "stream", refs: stacked, selectedKey: "worker" });
      await waitFor(() => expect(Source.instances).toHaveLength(2));
      fail(Source.instances[1]!);
      expect(result.current.error).toBe("follow stacks: Stream closed");
      expect(result.current.retry).toBeDefined();
    });

    it("reads bounded refs in seq windows instead of following the unbounded details", async () => {
      const store = seeded();
      store.append("metrics", metric("worker", 2, 200), metric("worker", 3, 300));
      const { result } = watch(store, { done: false, follow: "stream", refs: { ...refs, samples: { ...refs.samples, afterSeq: 1, toSeq: 2 } } });
      await waitFor(() => expect(result.current.nodes[0]?.rssBytes).toBe(200));
      await pause();
      expect(Source.instances).toHaveLength(0);
      expect(store.windows("metrics")).toEqual([[1, 2]]);
    });

    const long = () => {
      const store = traceStore();
      store.append("tree", identity("worker"));
      store.append("metrics", ...Array.from({ length: 4500 }, (_, i) => metric("worker", i + 1)));
      return store;
    };

    it("reads the history behind a first frame that does not start with the capture", async () => {
      const store = long();
      const { result } = watch(store, { done: false, follow: "stream" });
      act(() => Source.instances[0]!.send(frame([4499, 4500])));
      await waitFor(() => expect(result.current.samples).toHaveLength(3600));
      await waitFor(() => expect(result.current.loadingHistory).toBe(false));
      expect(store.windows("metrics")).toEqual([[2500, 4500], [500, 2500]]);
    });

    it("reads what a stream skipped between two frames, back to what it already held", async () => {
      const store = long();
      const { result } = watch(store, { done: false, follow: "stream" });
      act(() => Source.instances[0]!.send(frame(Array.from({ length: 1000 }, (_, i) => i + 1))));
      expect(store.fetch).not.toHaveBeenCalled();
      act(() => Source.instances[0]!.send(frame([4499, 4500])));
      await waitFor(() => expect(result.current.samples.map((sample) => sample.tick)).toEqual(Array.from({ length: 3600 }, (_, i) => i + 901)));
      await waitFor(() => expect(result.current.loadingHistory).toBe(false));
      expect(store.windows("metrics")).toEqual([[2500, 4500], [500, 2500]]);
    });

    it("does not read the store for frames that each start at the next tick", async () => {
      const store = traceStore();
      const { result } = watch(store, { done: false, follow: "stream" });
      for (const tick of [1, 2, 3, 4]) act(() => Source.instances[0]!.send(frame([tick])));
      await pause();
      expect(result.current.samples.map((sample) => sample.tick)).toEqual([1, 2, 3, 4]);
      expect(store.fetch).not.toHaveBeenCalled();
    });

    const exited = (key: string, tick: number) => ({ ...identity(key, 11), exitedAt: at(tick) });

    it("reads a skipped interval back to the last readings of a process that exited early in it", async () => {
      const store = traceStore();
      const gone = exited("quiet", 100);
      store.append("tree", identity("worker"), gone);
      for (let tick = 1; tick <= 8000; tick++) store.append("metrics", metric("worker", tick), ...(tick <= 100 ? [metric("quiet", tick)] : []));
      const { result } = watch(store, { done: false, follow: "stream" });
      const both = [identity("worker"), gone];
      act(() => Source.instances[0]!.send({ identities: both, metrics: [metric("worker", 1), metric("quiet", 1)], facets: [] }));
      act(() => Source.instances[0]!.send(frame([8000], both)));
      await waitFor(() => expect(result.current.nodes.find((node) => node.key === "quiet")).toMatchObject({ rssBytes: 100, lastSeenAt: at(100) }));
      await waitFor(() => expect(result.current.loadingHistory).toBe(false));
    });

    it("stops reading a skipped interval once nothing older could change any process's readings", async () => {
      const store = traceStore();
      const gone = exited("gone", 1);
      store.append("tree", identity("worker"), gone);
      store.append("metrics", metric("worker", 1), metric("gone", 1));
      store.append("metrics", ...Array.from({ length: 7999 }, (_, i) => metric("worker", i + 2)));
      const { result } = watch(store, { done: false, follow: "stream" });
      const both = [identity("worker"), gone];
      act(() => Source.instances[0]!.send({ identities: both, metrics: [metric("worker", 1), metric("gone", 1)], facets: [] }));
      act(() => Source.instances[0]!.send(frame([8000], both)));
      await waitFor(() => expect(result.current.samples).toHaveLength(3601));
      await waitFor(() => expect(result.current.loadingHistory).toBe(false));
      expect(store.windows("metrics")).toEqual([[6001, 8001], [4001, 6001]]);
    });

    it("keeps saying the connection is lost while history read behind the stream is shown", async () => {
      const store = long();
      const serve = store.fetch.getMockImplementation()!;
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      store.fetch.mockImplementation(async (url, init) => {
        await gate;
        return serve(url, init);
      });
      const { result } = watch(store, { done: false, follow: "stream" });
      act(() => Source.instances[0]!.send(frame([4499, 4500])));
      fail(Source.instances[0]!, 0);
      act(() => release());
      await waitFor(() => expect(result.current.samples).toHaveLength(3600));
      expect(result.current.error).toMatch(/Reconnecting/);
      act(() => {
        Source.instances[0]!.dispatchEvent(new Event("open"));
      });
      expect(result.current.error).toBeUndefined();
    });

    it.each([
      ["/", "/processes"],
      ["/recordings/1/", "/recordings/1/processes"],
    ])("reaches a store mounted at %s by a path of this host", (mount, path) => {
      watch(traceStore(), { done: false, follow: "stream", mount });
      expect(Source.instances[0]!.url).toBe(`${path}?follow=1&view=detail&stream=tree`);
    });

    it("follows a selected process's stacks from the seq it has read", async () => {
      const store = traceStore();
      store.append("stacks", { checkpointId: "c1", key: "worker" });
      const stacked: ProcessTraceRefs = { ...refs, stacks: { kind: "stacks", stream: "stacks" } };
      const { result } = watch(store, { done: false, follow: "stream", refs: stacked, selectedKey: "worker" });
      await waitFor(() => expect(Source.instances).toHaveLength(2));
      const source = Source.instances[1]!;
      expect(source.url).toBe("/recordings/1/traces/stacks/records?stream=stacks&afterSeq=1&follow=1");
      act(() => source.send({ seq: 2, checkpointId: "c2" }, "2"));
      act(() => source.send({ seq: 2, checkpointId: "c2" }, "2"));
      expect(result.current.stacks.map((stack) => stack.checkpointId)).toEqual(["c1", "c2"]);
    });
  });
});
