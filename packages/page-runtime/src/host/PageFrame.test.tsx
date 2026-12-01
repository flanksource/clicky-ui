// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { PageFrame } from "./PageFrame.tsx";
import { exampleLock } from "../link/testing-fixtures.ts";
import type { BridgeOptions } from "./bridge.ts";
const runtime = vi.hoisted(() => ({ options: undefined as BridgeOptions | undefined, created: [] as BridgeOptions[], send: vi.fn() }));
vi.mock("./bridge.ts", () => ({ createBridge: (options: BridgeOptions) => { runtime.options = options; runtime.created.push(options); return { send: runtime.send, dispose: vi.fn() }; } }));
const status = (state: "booting" | "ready" | "connecting") => ({ bridge: "page-runtime-v1" as const, session: runtime.options!.session, message: { type: "status" as const, state } });
async function mounted(props: Record<string, unknown>) {
  const element = document.createElement("div"); document.body.append(element);
  const root = createRoot(element);
  await act(() => root.render(createElement(PageFrame, props as never)));
  return { element, root, frame: element.querySelector("iframe")!, render: (next: Record<string, unknown>) => act(() => root.render(createElement(PageFrame, next as never))), close: async () => { await act(() => root.unmount()); element.remove(); } };
}
const pageProps = (page: string, extra: Record<string, unknown> = {}) => ({ runtimeOrigin: "https://runtime.example", open: { page, manifest: { dependencies: {} }, files: { [page]: "export default () => null;" } }, theme: { theme: "light", density: "compact" }, data: null, onError: vi.fn(), ...extra });

it("keeps the iframe and sends the latest bootstrap data while manual updates are controlled through its bridge", async () => {
  const element = document.createElement("div"); document.body.append(element);
  const root = createRoot(element);
  const props = { runtimeOrigin: "https://runtime.example", open: { page: "report.mdx", manifest: { dependencies: {} }, files: {} }, theme: { theme: "light", density: "compact" } as const, dataUpdates: false, data: { title: "first" }, onError: vi.fn() };
  try {
    await act(() => root.render(createElement(PageFrame, props)));
    const frame = element.querySelector("iframe");
    runtime.send.mockClear();
    await act(() => root.render(createElement(PageFrame, { ...props, data: { title: "latest" } })));
    expect({ sameFrame: element.querySelector("iframe") === frame, calls: runtime.send.mock.calls }).toEqual({ sameFrame: true, calls: [] });
    const message = { bridge: "page-runtime-v1" as const, session: runtime.options!.session, message: { type: "status" as const, state: "booting" as const } };
    runtime.options!.onMessage(message); runtime.options!.onMessage(message);
    expect(runtime.send).toHaveBeenCalledWith({ type: "data", data: { title: "latest" } });
  } finally { await act(() => root.unmount()); element.remove(); }
});

it("reports a changed lock once and avoids persisting an unchanged lock on every reload", async () => {
  const element = document.createElement("div"); document.body.append(element);
  const root = createRoot(element);
  const lock = exampleLock();
  const onMessage = vi.fn();
  const props = { runtimeOrigin: "https://runtime.example", open: { page: lock.page, lock, manifest: { dependencies: {} }, files: {} }, theme: { theme: "light", density: "compact" } as const, data: null, onError: vi.fn(), onMessage };
  try {
    await act(() => root.render(createElement(PageFrame, props)));
    runtime.options!.onMessage({ bridge: "page-runtime-v1", session: runtime.options!.session, message: { type: "lock", lock: structuredClone(lock) } });
    expect(onMessage).not.toHaveBeenCalled();
    const changed = { ...lock, versions: { ...lock.versions, react: "19.0.0" } };
    runtime.options!.onMessage({ bridge: "page-runtime-v1", session: runtime.options!.session, message: { type: "lock", lock: changed } });
    expect(onMessage).toHaveBeenCalledWith({ type: "lock", lock: changed });
  } finally { await act(() => root.unmount()); element.remove(); }
});

it("sends a changed page to the live frame as an open message and keeps the iframe, bridge and session", async () => {
  runtime.created.length = 0; runtime.send.mockClear();
  const props = pageProps("a.tsx");
  const view = await mounted(props);
  try {
    const before = { src: view.frame.src, session: runtime.options!.session };
    runtime.options!.onMessage(status("ready")); runtime.send.mockClear();
    const next = { ...props, open: pageProps("b.tsx").open };
    await view.render(next);
    expect({ src: view.frame.src, bridges: runtime.created.length, session: runtime.options!.session, sent: runtime.send.mock.calls }).toEqual({ src: before.src, bridges: 1, session: before.session, sent: [[{ type: "open", ...next.open }]] });
  } finally { await view.close(); }
});

it("reloads the iframe for a page change when the frame has not reported ready, so a booting or failed frame restarts cleanly", async () => {
  runtime.created.length = 0; runtime.send.mockClear();
  const view = await mounted(pageProps("a.tsx"));
  try {
    const before = view.frame.src;
    runtime.options!.onMessage(status("booting"));
    runtime.send.mockClear();
    await view.render(pageProps("b.tsx"));
    expect({ pathname: new URL(view.frame.src).pathname, changed: view.frame.src !== before, bridges: runtime.created.length, opens: runtime.send.mock.calls.filter(([message]) => message.type === "open") }).toEqual({ pathname: "/frame/b.tsx", changed: true, bridges: 2, opens: [] });
  } finally { await view.close(); }
});

it("reloads the iframe for a page change after the frame reports an error", async () => {
  runtime.created.length = 0;
  const view = await mounted(pageProps("a.tsx"));
  try {
    runtime.options!.onMessage(status("ready"));
    runtime.options!.onMessage({ bridge: "page-runtime-v1", session: runtime.options!.session, message: { type: "error", error: { phase: "render", file: "a.tsx", message: "boom" } } });
    await view.render(pageProps("b.tsx"));
    expect({ pathname: new URL(view.frame.src).pathname, bridges: runtime.created.length }).toEqual({ pathname: "/frame/b.tsx", bridges: 2 });
  } finally { await view.close(); }
});

it("answers the booting status that follows an in-place page change with the theme and latest data, not a second open", async () => {
  runtime.created.length = 0;
  const props = pageProps("a.tsx", { data: { title: "latest" } });
  const view = await mounted(props);
  try {
    runtime.options!.onMessage(status("connecting"));
    runtime.options!.onMessage(status("ready"));
    await view.render({ ...props, open: pageProps("b.tsx").open });
    runtime.send.mockClear();
    runtime.options!.onMessage(status("booting"));
    expect(runtime.send.mock.calls).toEqual([[{ type: "theme", ...props.theme }], [{ type: "data", data: props.data }]]);
  } finally { await view.close(); }
});

it("reloads the iframe when the runtime origin changes, even for a ready frame on the same page", async () => {
  runtime.created.length = 0;
  const props = pageProps("a.tsx");
  const view = await mounted(props);
  try {
    runtime.options!.onMessage(status("ready"));
    await view.render({ ...props, runtimeOrigin: "https://other-runtime.example" });
    expect({ origin: new URL(view.frame.src).origin, bridges: runtime.created.length }).toEqual({ origin: "https://other-runtime.example", bridges: 2 });
  } finally { await view.close(); }
});

it("requires explicit local same-origin embedding and preserves the frame URL and sandbox", async () => {
  const element = document.createElement("div"); document.body.append(element);
  const root = createRoot(element);
  const props = { runtimeOrigin: location.origin, open: { page: "report.tsx", manifest: { dependencies: {} }, files: {} }, theme: { theme: "light", density: "compact" } as const, data: null, onError: vi.fn() };
  try {
    await expect(act(async () => root.render(createElement(PageFrame, props)))).rejects.toThrow(/separate runtime origin/);
    await act(() => root.render(createElement(PageFrame, { ...props, origin: "same-origin-local" })));
    const frame = element.querySelector("iframe")!;
    expect(new URL(frame.src).origin).toBe(location.origin);
    expect(new URL(frame.src).pathname).toBe("/frame/report.tsx");
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts allow-same-origin allow-modals");
  } finally { await act(() => root.unmount()); element.remove(); }
});
