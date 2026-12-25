import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WORKSPACE_FILES_EVENT } from "../navigation/refresh";
import type { DocumentRepository } from "./types";
import { useWorkspaceFileEvents } from "./useWorkspaceFileEvents";

const repositories: DocumentRepository[] = [{ id: "repo-1", root: "/work/a repo", name: "repo", folders: [] }];

class Stream extends EventTarget {
  static opened: Stream[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {
    super();
    Stream.opened.push(this);
  }
  close() { this.closed = true; }
  emit(type: string, data: unknown) { this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data) })); }
}
const latest = () => Stream.opened.at(-1)!;
const received: unknown[] = [];
const record = (event: Event) => received.push((event as CustomEvent).detail);
let visibility = "visible";
const setVisibility = (value: string) => act(() => { visibility = value; document.dispatchEvent(new Event("visibilitychange")); });
const rescan = { repositoryId: "repo-1", events: [{ path: "", op: "rescan" }] };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("EventSource", Stream);
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility as DocumentVisibilityState);
  visibility = "visible";
  Stream.opened = [];
  received.length = 0;
  window.addEventListener(WORKSPACE_FILES_EVENT, record);
});
afterEach(() => {
  cleanup();
  window.removeEventListener(WORKSPACE_FILES_EVENT, record);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("streams each repository's file changes to the window", () => {
  const view = renderHook(() => useWorkspaceFileEvents(repositories));
  expect(Stream.opened.map((stream) => stream.url)).toEqual(["/__playground/gavel/api/workspace/events?root=%2Fwork%2Fa+repo"]);
  act(() => latest().emit("workspace-files", { events: [{ path: "a.md", op: "changed" }] }));
  expect(received).toEqual([{ repositoryId: "repo-1", events: [{ path: "a.md", op: "changed" }] }]);
  expect(view.result.current).toBe(false);
  view.unmount();
  expect(latest().closed).toBe(true);
});

it("reports an unavailable stream, retries ever more slowly and re-reads once it is back", () => {
  const view = renderHook(() => useWorkspaceFileEvents(repositories));
  act(() => latest().onerror!());
  expect(view.result.current).toBe(true);
  expect(latest().closed).toBe(true);
  act(() => vi.advanceTimersByTime(5000));
  expect(Stream.opened).toHaveLength(2);
  act(() => latest().onerror!());
  act(() => vi.advanceTimersByTime(5000));
  expect(Stream.opened).toHaveLength(2);
  act(() => vi.advanceTimersByTime(5000));
  expect(Stream.opened).toHaveLength(3);
  expect(received).toEqual([]);

  act(() => latest().onopen!());
  expect(view.result.current).toBe(false);
  expect(received).toEqual([rescan]);
});

it("reports a watcher failure the server announces", () => {
  const view = renderHook(() => useWorkspaceFileEvents(repositories));
  act(() => latest().emit("workspace-files-error", { error: "watch limit reached" }));
  expect(view.result.current).toBe(true);
});

it("holds no connection while the tab is hidden and re-reads on return", () => {
  renderHook(() => useWorkspaceFileEvents(repositories));
  setVisibility("hidden");
  expect(latest().closed).toBe(true);
  expect(Stream.opened).toHaveLength(1);
  setVisibility("visible");
  expect(Stream.opened).toHaveLength(2);
  act(() => latest().onopen!());
  expect(received).toEqual([rescan]);
});
