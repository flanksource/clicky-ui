import { randomUUID } from "@flanksource/clicky-ui/utils";
import { useLayoutEffect, useRef, useState, type IframeHTMLAttributes } from "react";
import type { FrameMessage, HostMessage, JsonValue, Theme } from "../schema.ts";
import { createBridge, type PageBridge } from "./bridge.ts";
import { validateFrameOrigin, type FrameOrigin } from "./origin.ts";
import { registerPageRuntimeDebug } from "./debug-runtime.tsx";

export type PageFrameProps = Omit<IframeHTMLAttributes<HTMLIFrameElement>, "src" | "sandbox" | "onError"> & {
  runtimeOrigin: string; open: Omit<Extract<HostMessage, { type: "open" }>, "type">; theme: Theme; data: JsonValue;
  onMessage?: (message: FrameMessage) => void; onError: (error: Error) => void;
  onBridge?: (bridge: PageBridge | null) => void;
  /** False when the host sends data updates through the bridge; bootstrap still receives the latest data. */
  dataUpdates?: boolean;
  /** Local development only: embed on the host origin while P7 isolation is deferred. */
  origin?: FrameOrigin;
};

/** What the host knows of the frame it embeds: the page it shows and whether that page last reported `ready`. */
type LiveFrame = { session: string; page: string; ready: boolean; debug: ReturnType<typeof registerPageRuntimeDebug> };

/**
 * One iframe per runtime origin. A change of `open.page` is sent to the live frame as an `open` message and the frame renders the
 * page in place; the iframe reloads only when the runtime origin changes or the frame has not reported `ready` for the page it shows.
 */
export function PageFrame({ runtimeOrigin, origin = "cross-origin", open, theme, data, dataUpdates = true, onMessage, onError, onBridge, ...props }: PageFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef({ open, theme, data, onMessage, onError, onBridge });
  const bridge = useRef<PageBridge | null>(null);
  const live = useRef<LiveFrame | null>(null);
  const [boots, setBoots] = useState(0);
  useLayoutEffect(() => {
    latest.current = { open, theme, data, onMessage, onError, onBridge };
  }, [open, theme, data, onMessage, onError, onBridge]);
  useLayoutEffect(() => {
    const target = frame.current?.contentWindow;
    if (!target || !frame.current) throw new Error("PageFrame has no contentWindow");
    validateFrameOrigin({ runtimeOrigin, hostOrigin: location.origin, origin });
    const session = randomUUID();
    const page = latest.current.open.page;
    const state: LiveFrame = { session, page, ready: false, debug: registerPageRuntimeDebug({ session, page, origin: runtimeOrigin }) };
    live.current = state;
    let opened = false;
    bridge.current = createBridge({ target, origin: runtimeOrigin, session, direction: "host", onError: (error) => { state.debug.fail(error); latest.current.onError(error); }, onMessage: (envelope) => {
      const message = envelope.message as FrameMessage;
      state.debug.receive(message);
      if (message.type === "status") state.ready = message.state === "ready"; else if (message.type === "error") state.ready = false;
      if (message.type === "lock" && JSON.stringify(message.lock) === JSON.stringify(latest.current.open.lock)) return;
      if (message.type === "status" && (message.state === "connecting" || (message.state === "booting" && !opened))) { opened = true; bridge.current!.send({ type: "open", ...latest.current.open }); return; }
      if (message.type === "status" && message.state === "booting") { bridge.current!.send({ type: "theme", ...latest.current.theme }); bridge.current!.send({ type: "data", data: latest.current.data }); }
      latest.current.onMessage?.(message);
    } });
    latest.current.onBridge?.(bridge.current);
    const params = new URLSearchParams({ session, host: location.origin });
    if (origin === "same-origin-local") params.set("origin", origin);
    frame.current.src = `${runtimeOrigin}/frame/${page.split("/").map(encodeURIComponent).join("/")}#${params}`;
    return () => { state.debug.dispose(); bridge.current?.dispose(); bridge.current = null; live.current = null; latest.current.onBridge?.(null); };
  }, [runtimeOrigin, origin, boots]);
  useLayoutEffect(() => {
    const state = live.current;
    if (!state || state.page === open.page) return;
    if (!state.ready || !bridge.current) { setBoots((count) => count + 1); return; }
    state.debug.dispose();
    state.debug = registerPageRuntimeDebug({ session: state.session, page: open.page, origin: runtimeOrigin });
    state.page = open.page; state.ready = false;
    bridge.current.send({ type: "open", ...latest.current.open });
  }, [open.page, runtimeOrigin]);
  useLayoutEffect(() => { bridge.current?.send({ type: "theme", ...theme }); }, [theme]);
  useLayoutEffect(() => { if (dataUpdates) bridge.current?.send({ type: "data", data }); }, [data, dataUpdates]);
  return <iframe {...props} ref={frame} title={props.title ?? open.page} sandbox="allow-scripts allow-same-origin allow-modals" />;
}
