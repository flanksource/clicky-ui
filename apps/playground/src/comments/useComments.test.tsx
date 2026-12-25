import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { quoteAnchor } from "@flanksource/clicky-ui/file-findings";
import { anchorTarget, useComments } from "./useComments";
import { PageReloadProvider } from "../page-reload";
import { editState } from "../visual-edit/edit-state";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("feedback loading scope", () => {
  it("patches a comment by ID and refreshes the stored text", async () => {
    const id = "reply-id";
    const original = { id, parentId: "root-id", body: "Check spacing" };
    const amended = { ...original, body: "Check heading spacing" };
    let stored = original;
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method !== "PATCH") return Response.json({ comments: [stored] });
      stored = amended;
      return Response.json(amended);
    });
    vi.stubGlobal("fetch", fetcher);
    const { result } = renderHook(() => useComments("example", { current: null }));
    await waitFor(() => expect(result.current.comments).toEqual([original]));

    await act(() => result.current.edit(id, amended.body));

    expect(fetcher).toHaveBeenCalledWith(`/__playground/comments/${id}`, expect.objectContaining({
      method: "PATCH", body: JSON.stringify({ body: amended.body }),
    }));
    await waitFor(() => expect(result.current.comments).toEqual([amended]));
  });

  it("shows a pending root immediately and replaces it with the server result", async () => {
    let complete!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => init?.method === "POST" ? new Promise<Response>(resolve => { complete = resolve; }) : Promise.resolve(Response.json({ comments: [] }))));
    const { result } = renderHook(() => useComments("optimistic", { current: null }, { capture: async () => ({ source: "optimistic.tsx", html: "<p>Target</p>" }) }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    let posting!: Promise<void>;
    act(() => { posting = result.current.create({ body: "Check alignment" }); });
    expect(result.current.comments).toMatchObject([{ body: "Check alignment", submission: { state: "sending" } }]);
    await waitFor(() => expect(complete).toBeTypeOf("function"));
    const saved = { id: "saved-root", body: "Check alignment", createdAt: "2026-01-01T00:00:00Z", author: null };
    await act(async () => { complete(Response.json(saved)); await posting; });
    expect(result.current.comments).toEqual([{ ...saved, page: "optimistic" }]);
  });

  it("retains a failed optimistic root with its content and error", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => init?.method === "POST" ? Response.json({ error: "Storage unavailable" }, { status: 503 }) : Response.json({ comments: [] })));
    const { result } = renderHook(() => useComments("optimistic", { current: null }, { capture: async () => ({ source: "optimistic.tsx", html: "<p>Target</p>" }) }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => { await expect(result.current.create({ body: "Keep this draft" })).rejects.toThrow(); });
    expect(result.current.comments).toMatchObject([{ body: "Keep this draft", submission: { state: "failed", error: "Storage unavailable" } }]);
  });
  it.each(["element", "frame"])("posts a %s review decision before reloading through the host callback", async (mode) => {
    const source = "export default () => <div />;";
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => Response.json(
      url.startsWith("/__playground/sources") ? { source } : init?.method === "POST" ? { id: "decision" } : { comments: [] },
    ));
    vi.stubGlobal("fetch", fetcher);
    const reload = vi.fn();
    const content = document.createElement("div");
    content.textContent = "Review me";
    const { result } = renderHook(() => useComments("example", { current: content }, mode === "frame" ? { capture: async () => ({ source: "example.tsx", html: "<div>Review me</div>" }) } : {}), {
      wrapper: ({ children }) => <PageReloadProvider value={reload}>{children}</PageReloadProvider>,
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.create({ body: "", reviewDecision: "approved" }));
    const posted = fetcher.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(posted?.[1]?.body))).toMatchObject({ reviewDecision: "approved", expectedSource: source, page: "example" });
    expect(reload).toHaveBeenCalledExactlyOnceWith({ reason: "review", page: "example" });
  });

  it("loads only page feedback until global feedback is requested", async () => {
    const fetcher = vi.fn(async (_url: string) => new Response(JSON.stringify({ comments: [] }), { headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetcher);
    const { result, rerender } = renderHook(({ all }) => useComments("example", { current: null }, { all }), { initialProps: { all: false } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetcher.mock.calls.map((call) => call[0])).toEqual(["/__playground/comments?page=example"]);
    rerender({ all: true });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetcher.mock.calls.map((call) => call[0])).toEqual([
      "/__playground/comments?page=example", "/__playground/comments",
    ]);
  });
});

const ORIGINAL = { id: "root", page: "example", body: "Check spacing" };
const listed = (comments: unknown[], etag?: string) => Response.json({ comments }, etag ? { headers: { etag } } : undefined);
const poll = () => act(async () => { window.dispatchEvent(new Event("focus")); });

function deferred() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>(done => { resolve = done; });
  return { promise, resolve };
}

describe("comment polling", () => {
  it("sends the last ETag and treats 304 as unchanged, keeping the same list", async () => {
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) =>
      new Headers(init?.headers).get("If-None-Match") === '"v1"' ? new Response(null, { status: 304 }) : listed([ORIGINAL], '"v1"'));
    vi.stubGlobal("fetch", fetcher);
    let renders = 0;
    const { result } = renderHook(() => { renders++; return useComments("example", { current: null }, { poll: true }); });
    await waitFor(() => expect(result.current.comments).toEqual([ORIGINAL]));
    const first = result.current;
    const rendered = renders;

    await poll();
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });

    expect(new Headers(fetcher.mock.calls[1]?.[1]?.headers).get("If-None-Match")).toBe('"v1"');
    expect({ sameValue: result.current === first, rerenders: renders - rendered, error: result.current.error }).toEqual({ sameValue: true, rerenders: 0, error: null });
  });

  it("keeps the loaded comments and reports the error when a later poll fails", async () => {
    let failing = false;
    vi.stubGlobal("fetch", vi.fn(async () => failing ? Response.json({ error: "gavel is down" }, { status: 502 }) : listed([ORIGINAL])));
    const { result } = renderHook(() => useComments("example", { current: null }, { poll: true }));
    await waitFor(() => expect(result.current.comments).toEqual([ORIGINAL]));

    failing = true;
    await poll();
    await waitFor(() => expect(result.current.error).toBe("gavel is down"));
    expect({ comments: result.current.comments, loading: result.current.loading }).toEqual({ comments: [ORIGINAL], loading: false });
  });

  it("keeps reporting a first load that failed while it is retried", async () => {
    const retry = deferred();
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: "gavel is down" }, { status: 502 }))
      .mockReturnValueOnce(retry.promise);
    vi.stubGlobal("fetch", fetcher);
    const { result } = renderHook(() => useComments("example", { current: null }, { poll: true }));
    await waitFor(() => expect(result.current.error).toBe("gavel is down"));

    await poll();
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect({ error: result.current.error, loading: result.current.loading }).toEqual({ error: "gavel is down", loading: false });

    await act(async () => { retry.resolve(listed([ORIGINAL])); });
    await waitFor(() => expect(result.current.error).toBeNull());
  });

  it("does not let a poll sent before a change overwrite the change", async () => {
    const stale = deferred();
    const amended = { ...ORIGINAL, body: "Check heading spacing" };
    let stored = ORIGINAL;
    let gets = 0;
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") { stored = amended; return Response.json(amended); }
      return ++gets === 2 ? stale.promise : listed([stored]);
    }));
    const { result } = renderHook(() => useComments("example", { current: null }, { poll: true }));
    await waitFor(() => expect(result.current.comments).toEqual([ORIGINAL]));
    await poll();
    await waitFor(() => expect(gets).toBe(2));

    await act(() => result.current.edit("root", amended.body));
    await act(async () => { stale.resolve(listed([ORIGINAL])); await new Promise(resolve => setTimeout(resolve, 10)); });

    expect(result.current.comments).toEqual([amended]);
  });
});

describe("posting a comment", () => {
  const capture = async () => ({ source: "optimistic.tsx", html: "<p>Target</p>" });
  const posting = (post: ReturnType<typeof deferred>) => vi.fn((_url: string, init?: RequestInit) => init?.method === "POST" ? post.promise : Promise.resolve(listed([])));
  const unloadBlocked = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("leaves navigation free while it saves, but still warns before the tab closes", async () => {
    const post = deferred();
    vi.stubGlobal("fetch", posting(post));
    const { result } = renderHook(() => useComments("slow", { current: null }, { capture }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    let pending!: Promise<void>;
    act(() => { pending = result.current.create({ body: "Slow" }); });

    expect({ confirm: editState.confirm(), leave: editState.leave(() => {}), unload: unloadBlocked() }).toEqual({ confirm: true, leave: true, unload: true });

    await act(async () => { post.resolve(Response.json({ id: "saved", body: "Slow", createdAt: "2026-01-01T00:00:00Z", author: null })); await pending; });
    expect(unloadBlocked()).toBe(false);
  });

  it("reports a failed post even after moving to another page", async () => {
    const post = deferred();
    vi.stubGlobal("fetch", posting(post));
    const { result, rerender } = renderHook(({ page }) => useComments(page, { current: null }, { capture }), { initialProps: { page: "first" } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    let pending!: Promise<void>;
    act(() => { pending = result.current.create({ body: "Keep this" }); });
    rerender({ page: "second" });

    await act(async () => { post.resolve(Response.json({ error: "Storage unavailable" }, { status: 503 })); await expect(pending).rejects.toThrow("Storage unavailable"); });

    expect(editState.snapshot().error).toMatchObject({ message: "Storage unavailable" });
    rerender({ page: "first" });
    await waitFor(() => expect(result.current.comments).toMatchObject([{ body: "Keep this", submission: { state: "failed" } }]));
    editState.clearError();
  });
});

describe("comment capture target", () => {
  const RENDERED = `<div data-annotated-markdown="">
    <h1 data-source-start="1" data-source-end="1">Runbook</h1>
    <p data-source-start="3" data-source-end="3" id="deploy">Check the error rate, then roll back.</p>
    <p data-source-start="5" data-source-end="5" id="after">Post a summary.</p>
  </div>`;
  const locator = { path: ["Runbook"], prefix: "Check the", quote: "error rate", suffix: "then roll" };

  it("captures the rendered block holding a quote anchor's words", () => {
    document.body.innerHTML = `<main>${RENDERED}</main>`;
    expect(anchorTarget(document.querySelector("main")!, quoteAnchor(locator))?.id).toBe("deploy");
  });

  it("has no target once the quoted words are gone", () => {
    document.body.innerHTML = `<main>${RENDERED.replace("error rate", "latency")}</main>`;
    expect(anchorTarget(document.querySelector("main")!, quoteAnchor(locator))).toBeNull();
  });
});
