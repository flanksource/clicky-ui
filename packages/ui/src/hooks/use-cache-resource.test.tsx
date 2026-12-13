import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EventSourceProvider } from "./event-source-provider";
import type { EventSourceLike } from "./event-source";
import { cacheQueryString, fetchCacheResource, useCacheResource } from "./use-cache-resource";
import { registerDebugConsole, setDebugCaptureLevel } from "../data/debugConsoleSignal";

type Row = { id: string; status: string };

class FakeSource extends EventTarget {
  readyState = 1;
  close = vi.fn();
  onopen = null;
  onmessage = null;
  onerror = null;
  constructor(readonly url: string) { super(); }
  emit(kind: string) {
    this.dispatchEvent(new MessageEvent(kind, { data: JSON.stringify({ kind, key: "org/1" }) }));
  }
}

let opened: FakeSource[];
let responses: { rows: Row[]; total: number; cursor: string | null }[];
let requested: string[];

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  opened = [];
  requested = [];
  responses = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    requested.push(url);
    const next = responses.shift();
    if (!next) throw new Error(`no response queued for ${url}`);
    const headers: Record<string, string> = { "Content-Range": `0-${next.rows.length - 1}/${next.total}` };
    if (next.cursor !== null) headers["X-Change-Cursor"] = next.cursor;
    return new Response(JSON.stringify(next.rows), { headers });
  }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("arms registry requests only when a debug console is capturing", async () => {
  const release = registerDebugConsole(() => undefined);
  try {
    for (const level of ["debug", "off"]) {
      setDebugCaptureLevel(level);
      responses.push({ rows: [], total: 0, cursor: null });
      await fetchCacheResource({ base: "/api/cache-data", resource: "prs" });
      const headers = new Headers(vi.mocked(fetch).mock.lastCall?.[1]?.headers);
      expect(headers.get("X-Debug-Level")).toBe(level === "debug" ? "debug" : null);
      expect(headers.get("Prefer")).toBe("count=exact");
    }
  } finally {
    setDebugCaptureLevel("off");
    release();
  }
});

function wrapper({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  const [factory] = useState(() => (url: string) => {
    const source = new FakeSource(url);
    opened.push(source);
    return source as unknown as EventSourceLike;
  });
  return createElement(QueryClientProvider, { client }, createElement(EventSourceProvider, { value: factory }, children));
}

const open = { id: "1", status: "open" };
const done = { id: "1", status: "done" };

it("serializes PostgREST params in a stable order, repeating list values", () => {
  expect(cacheQueryString({ status: "eq.open", order: "updatedAt.desc", skip: undefined, label: ["eq.a", "eq.b"] }))
    .toBe("label=eq.a&label=eq.b&order=updatedAt.desc&status=eq.open");
});

it("lists rows with their exact total and subscribes from the rows' cursor", async () => {
  responses.push({ rows: [open], total: 7, cursor: "c-41" });
  const { result } = renderHook(() => useCacheResource<Row>({ base: "/api/cache-data", resource: "todos", params: { status: "eq.open" } }), { wrapper });
  await waitFor(() => expect(result.current.data).toEqual({ rows: [open], total: 7, cursor: "c-41" }));
  expect(requested).toEqual(["/api/cache-data/todos?status=eq.open"]);
  await waitFor(() => expect(opened.map(source => source.url)).toEqual(["/api/cache-data/todos/changes?after=c-41"]));
});

it("invalidates rows for a recorded event even if following pauses before the debounce expires", async () => {
  responses.push({ rows: [open], total: 1, cursor: "c-1" }, { rows: [done], total: 1, cursor: "c-2" });
  const { result, rerender } = renderHook(
    (follow) => useCacheResource<Row>({ base: "/api/cache-data", resource: "todos", follow }),
    { wrapper, initialProps: true },
  );
  await waitFor(() => expect(opened).toHaveLength(1));
  act(() => opened[0].dispatchEvent(new MessageEvent("updated", { data: '{"key":"org/1"}', lastEventId: "c-2" })));
  rerender(false);
  rerender(true);
  expect(opened[1]?.url).toBe("/api/cache-data/todos/changes?after=c-2");
  await act(() => vi.advanceTimersByTimeAsync(150));
  expect(result.current.data?.rows).toEqual([done]);
});

it("refetches once for a burst of changes and keeps the feed open", async () => {
  responses.push({ rows: [open], total: 1, cursor: "c-1" }, { rows: [done], total: 1, cursor: "c-4" });
  const { result } = renderHook(() => useCacheResource<Row>({ base: "/api/cache-data", resource: "todos" }), { wrapper });
  await waitFor(() => expect(opened).toHaveLength(1));
  act(() => {
    for (const kind of ["added", "updated", "removed", "dropped"]) opened[0].emit(kind);
  });
  await act(() => vi.advanceTimersByTimeAsync(150));
  await waitFor(() => expect(result.current.data?.rows).toEqual([done]));
  expect(requested).toHaveLength(2);
  expect(opened).toHaveLength(1);
  expect(opened[0].close).not.toHaveBeenCalled();
});

it.each([
  ["a reset", (source: FakeSource) => source.dispatchEvent(new Event("reset"))],
  ["a closed feed", (source: FakeSource) => { source.readyState = 2; source.dispatchEvent(new Event("error")); }],
])("refetches and subscribes again from the new cursor after %s", async (_, end) => {
  responses.push({ rows: [open], total: 1, cursor: "c-1" }, { rows: [done], total: 1, cursor: "c-9" });
  renderHook(() => useCacheResource<Row>({ base: "/api/cache-data", resource: "todos" }), { wrapper });
  await waitFor(() => expect(opened).toHaveLength(1));
  act(() => end(opened[0]));
  await act(() => vi.advanceTimersByTimeAsync(150));
  await waitFor(() => expect(opened.map(source => source.url)).toEqual([
    "/api/cache-data/todos/changes?after=c-1",
    "/api/cache-data/todos/changes?after=c-9",
  ]));
  expect(opened[0].close).toHaveBeenCalled();
});

it("clears visible rows immediately when feed permissions change", async () => {
  responses.push({ rows: [open], total: 1, cursor: "before-revocation" });
  const { result } = renderHook(() => useCacheResource<Row>({ base: "/api/cache-data", resource: "todos" }), { wrapper });
  await waitFor(() => expect(opened).toHaveLength(1));
  expect(result.current.data?.rows).toEqual([open]);
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
  act(() => opened[0].dispatchEvent(new MessageEvent("reset", { data: JSON.stringify({ reason: "permissions" }) })));
  await waitFor(() => expect(result.current.data?.rows).toEqual([]));
  expect(opened[0].close).toHaveBeenCalledTimes(1);
});

it("retries a failed snapshot and subscribes again after the feed closes", async () => {
  responses.push({ rows: [open], total: 1, cursor: "before-close" });
  const { result } = renderHook(() => useCacheResource<Row>({ base: "/api/cache-data", resource: "todos" }), { wrapper });
  await waitFor(() => expect(opened).toHaveLength(1));
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response("unavailable", { status: 503 }))
    .mockResolvedValueOnce(new Response(JSON.stringify([done]), { headers: {
      "Content-Range": "0-0/1", "X-Change-Cursor": "after-recovery",
    } }));
  vi.stubGlobal("fetch", fetch);
  act(() => {
    opened[0].readyState = 2;
    opened[0].dispatchEvent(new Event("error"));
  });
  await waitFor(() => expect(result.current.error?.message).toContain("503"));
  expect(fetch).toHaveBeenCalledTimes(1);
  await act(() => vi.advanceTimersByTimeAsync(2_000));
  await waitFor(() => expect(opened[1]?.url).toBe("/api/cache-data/todos/changes?after=after-recovery"));
  expect(result.current.data?.rows).toEqual([done]);
});

it("leaves revoked rows cleared when the replacement snapshot is forbidden", async () => {
  responses.push({ rows: [open], total: 1, cursor: "before-revoke" });
  const { result } = renderHook(() => useCacheResource<Row>({ base: "/api/cache-data", resource: "todos" }), { wrapper });
  await waitFor(() => expect(opened).toHaveLength(1));
  const fetch = vi.fn(async () => new Response("forbidden", { status: 403 }));
  vi.stubGlobal("fetch", fetch);
  act(() => opened[0].dispatchEvent(new MessageEvent("reset", { data: JSON.stringify({ reason: "permissions" }) })));
  await waitFor(() => expect(result.current.error?.message).toContain("403"));
  await act(() => vi.advanceTimersByTimeAsync(5_000));
  expect(result.current.data?.rows).toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(opened).toHaveLength(1);
});

it("reads every page of a resource larger than one page, subscribing from the first page's cursor", async () => {
  const rows = [{ id: "1", status: "open" }, { id: "2", status: "open" }, { id: "3", status: "done" }];
  responses.push(
    { rows: rows.slice(0, 2), total: 3, cursor: "c-1" },
    { rows: rows.slice(2), total: 3, cursor: "c-2" },
  );
  const { result } = renderHook(() => useCacheResource<Row>({ base: "/api/cache-data", resource: "todos", params: { limit: "2" }, all: true }), { wrapper });
  await waitFor(() => expect(result.current.data).toEqual({ rows, total: 3, cursor: "c-1" }));
  expect(requested).toEqual(["/api/cache-data/todos?limit=2&offset=0", "/api/cache-data/todos?limit=2&offset=2"]);
  await waitFor(() => expect(opened.map(source => source.url)).toEqual(["/api/cache-data/todos/changes?after=c-1"]));
});

it("aborts the list read when its last observer unmounts", async () => {
  let signal: AbortSignal | undefined;
  vi.stubGlobal("fetch", vi.fn((_url: string, init: RequestInit) => {
    signal = init.signal ?? undefined;
    return new Promise<Response>(() => {});
  }));
  const { unmount } = renderHook(() => useCacheResource<Row>({ base: "/api/cache-data", resource: "todos" }), { wrapper });
  await waitFor(() => expect(signal).toBeDefined());
  unmount();
  await waitFor(() => expect(signal?.aborted).toBe(true));
});

it("opens no feed for a resource without one", async () => {
  responses.push({ rows: [open], total: 1, cursor: null });
  const { result } = renderHook(() => useCacheResource<Row>({ base: "/api/cache-data", resource: "todos" }), { wrapper });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(opened).toEqual([]);
});

it("reports a failed list with its status and body", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("forbidden\n", { status: 403 })));
  const { result } = renderHook(() => useCacheResource<Row>({ base: "/api/cache-data", resource: "todos" }), { wrapper });
  await waitFor(() => expect(result.current.error?.message).toBe("todos: 403 forbidden"));
});
