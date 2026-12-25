import { startPageAgent, validateHostMessage } from "@flanksource/page-runtime/frame/agent";
import type { AgentFrameMessage, AgentSelection } from "@flanksource/page-runtime/schema";
import type { ContextMenuActionContext } from "@flanksource/clicky-ui/react-grab";
import { grabberPlugin, registerGrabberPlugin, sidebarButtonPlugin, sidebarPluginName } from "../../../../packages/ui/src/comments/gavel/react-grab-actions";
import { captureScreenshot, releaseScreenshotCapture, screenshotCaptureSupported } from "../comments/screenshot";
import { bridgeMessage, envelope, externalTitle, panelMode, type HostMessage, type HostState } from "./model";
import { hoverSize } from "./host-hover-resize";
import { mountHost } from "./host-dom";
import { commentPlugin } from "@flanksource/clicky-ui/react-grab/core";
import { GAVEL_SVG, GAVEL_FILLED_SVG } from "./gavel-icon";
import { acquireGrab } from "./host-grab";
import { sidebarWidth } from "./host-resize";
import { bookmarkletFrame } from "./origin";

const PLUGIN_PREFIX = "playground";

declare global {
  interface Window { __PLAYGROUND_GRABBER__?: { focus: () => void; close: () => void } }
}

/**
 * `playground` is any URL on the playground origin; the bookmarklet passes its own script URL.
 */
export type HostOptions = { playground: string };

export function installBookmarklet(options: HostOptions) {
  if (window.__PLAYGROUND_GRABBER__) { window.__PLAYGROUND_GRABBER__.focus(); return; }
  if (!["http:", "https:", "file:"].includes(location.protocol)) throw new Error("The shared page agent requires an HTTP(S) or file document");
  const session = crypto.randomUUID();
  const { src: frameSrc, origin } = bookmarkletFrame({ documentUrl: location.href, session, playground: options.playground });
  let ready = false;
  let closed = false;
  let screenshotRequested = false;
  let version = 0;
  let state: HostState = { url: location.href, title: externalTitle({ url: location.href, title: document.title }) };
  const send = (message: HostMessage) => ui.frame.contentWindow?.postMessage(envelope(session, message), origin);
  const error = (cause: unknown) => { ui.resume(); send({ type: "error", error: cause instanceof Error ? cause.message : String(cause) }); };
  // The toolbar's sidebar button is registered once the picker exists; until then there is nothing to refresh.
  let sidebarChanged = (_open: boolean) => {};
  const ui = mountHost({
    frameUrl: frameSrc,
    onWidth: width => send({ type: "sidebar-width", width }),
    onPresentation: mode => send({ type: "presentation", mode }),
    onPosition: position => send({ type: "fab-position", ...position }),
    onOpenChange: open => sidebarChanged(open),
    onHoverSize: size => send({ type: "hover-size", ...size }),
  });

  // The toolbar's Comment actions start the page agent's own selection, which arrives in receive() like a picked one.
  const commentFromToolbar = (context: ContextMenuActionContext, { screenshot }: { screenshot: boolean }) => {
    if (!context.enterPromptMode) throw new Error("React Grab offered no way to start a comment on the selected element");
    screenshotRequested = screenshot;
    context.hideContextMenu();
    context.cleanup();
    context.enterPromptMode();
  };

  async function select(selection: AgentSelection) {
    const revision = ++version;
    const url = location.href;
    const screenshot = screenshotRequested;
    screenshotRequested = false;
    try {
      const image = screenshot ? await captureScreenshot({ rect: { x: selection.rect.left, y: selection.rect.top, width: selection.rect.width, height: selection.rect.height }, isLive: () => !closed && version === revision && location.href === url }) : undefined;
      if (closed || version !== revision || location.href !== url) return;
      state = { url, title: externalTitle({ url, title: document.title }), selection: { anchor: selection.anchor, label: selection.label, element: { source: selection.element.source, componentName: selection.element.componentName, html: selection.element.html, locators: selection.element.locators, pageUrl: url, ...(image ? { screenshot: image } : {}) } } };
      send({ type: "state", state });
    } catch (cause) { error(cause); }
    finally { if (!closed && version === revision) ui.resume(); }
  }

  function receive(message: AgentFrameMessage) {
    if (message.type === "selection") void select(message.selection);
    else if (message.type === "focus") { ui.showRail(); send(message); }
    else if (message.type === "anchors") send({ type: "anchors", anchors: message.anchors.map(anchor => ({ anchor: anchor.anchor, available: anchor.state !== "orphaned", label: anchor.state === "moved" ? `${anchor.label} (moved)` : anchor.label, ...(anchor.rect ? { top: anchor.rect.top } : {}) })) });
    else if (message.type === "keys" && message.key === "c") { ui.frame.hidden = true; agent.receive({ type: "pick" }); }
    else if (message.type === "keys" && message.key === "Escape") ui.resume();
  }
  // The grabber's plugin goes on before the page agent starts, so the default action the agent restores on each restart is Comment.
  let owned: ReturnType<typeof acquireGrab>;
  try { owned = acquireGrab(); } catch (cause) { ui.close(); throw cause; }
  let unregisterPlugin = () => {};
  const releaseGrab = () => { owned.grab.unregisterPlugin(sidebarPluginName(PLUGIN_PREFIX)); unregisterPlugin(); if (owned.created) owned.grab.dispose(); };
  // The gavel icon on the toolbar opens and closes the sidebar like the FAB and the panel's minimize do; registering again refreshes its pressed state.
  const toggleSidebar = () => {
    if (ui.minimized()) ui.showRail();
    else { agent.receive({ type: "mode", mode: "off" }); ui.minimize(); }
  };
  const registerSidebarButton = (open: boolean) => owned.grab.registerPlugin(sidebarButtonPlugin({ idPrefix: PLUGIN_PREFIX, icon: open ? GAVEL_FILLED_SVG : GAVEL_SVG, open, toggle: toggleSidebar }));
  sidebarChanged = registerSidebarButton;
  const start = () => startPageAgent({ root: document.body, page: location.href, sourceContext: { mode: "external-document", url: location.href }, send: receive, error, picker: owned.grab });
  let agent: ReturnType<typeof startPageAgent>;
  try {
    unregisterPlugin = registerGrabberPlugin({
      grab: owned.grab,
      comment: commentPlugin,
      plugin: grabberPlugin({
        idPrefix: PLUGIN_PREFIX,
        enabled: ({ element }) => !element.closest("[data-react-grab-ignore]"),
        onComment: commentFromToolbar,
        captureSupported: screenshotCaptureSupported,
        capture: captureScreenshot,
        notify: ({ message }) => ui.error(message),
      }),
    });
    registerSidebarButton(!ui.minimized());
    agent = start();
  } catch (cause) { releaseGrab(); ui.close(); throw cause; }

  function onMessage(event: MessageEvent) {
    if (event.origin !== origin || event.source !== ui.frame.contentWindow) return;
    const message = bridgeMessage(event.data, session);
    if (!message) return;
    try {
      switch (message["type"]) {
        case "ready":
          ui.layout(sidebarWidth(message["width"]), false);
          if (message["hover"] !== undefined) ui.hoverLayout(hoverSize(message["hover"]));
          if (message["mode"] !== undefined) ui.preferPresentation(panelMode(message["mode"]));
          ready = true; ui.root.shadowRoot?.querySelector(".error")?.remove(); send({ type: "state", state }); break;
        case "presentation-request": ui.setPresentation(panelMode(message["mode"])); break;        case "sidebar-layout":
          if (typeof message["maximized"] !== "boolean") throw new Error("Invalid detail mode");
          ui.layout(sidebarWidth(message["width"]), message["maximized"]); break;
        case "minimize": agent.receive({ type: "mode", mode: "off" }); ui.minimize(); break;
        case "open-rail": ui.showRail(); break;
        case "dialog":
          if (typeof message["open"] !== "boolean") throw new Error("Invalid dialog presentation");
          ui.dialog(message["open"]); break;
        case "fab-position":
          if (typeof message["x"] !== "number" || !Number.isFinite(message["x"]) || typeof message["y"] !== "number" || !Number.isFinite(message["y"])) throw new Error("Invalid FAB position");
          ui.position({ x: message["x"], y: message["y"] }); break;
        case "draft":
          if (typeof message["active"] !== "boolean" || (message["active"] && typeof message["anchor"] !== "string")) throw new Error("Invalid floating comment presentation");
          ui.draft(message["active"], typeof message["anchor"] === "string" ? message["anchor"] : undefined); break;
        case "draft-size":
          if (typeof message["height"] !== "number" || !Number.isFinite(message["height"]) || message["height"] <= 0) throw new Error("Invalid floating comment height");
          ui.draftSize(message["height"]); break;
        case "pick": screenshotRequested = message["screenshot"] === true; ui.frame.hidden = true; agent.receive({ type: "mode", mode: "comment" }); break;
        case "page": agent.receive({ type: "page" }); break;
        case "pins": {
          const command = validateHostMessage(message);
          if (command.type !== "pins") throw new Error("Unexpected bookmarklet pins command");
          agent.receive(command); break;
        }
        case "highlight": case "scroll": {
          const command = validateHostMessage(message);
          if (command.type !== "highlight" && command.type !== "scroll") throw new Error("Unexpected bookmarklet command");
          agent.receive(command); break;
        }
        case "close": close(); break;
        default: throw new Error(`Unknown bookmarklet command ${String(message["type"])}`);
      }
    } catch (cause) { error(cause); }
  }
  window.addEventListener("message", onMessage);
  const startup = setTimeout(() => { if (!ready) ui.error("Playground comments could not load. Check that the playground is running and this page permits its scripts and frames."); }, 15000);
  const navigation = setInterval(() => {
    if (state.url === location.href) return;
    version++; agent.dispose();
    try { agent = start(); } catch (cause) { error(cause); return; }
    state = { url: location.href, title: externalTitle({ url: location.href, title: document.title }) }; ui.pageChanged(); send({ type: "state", state });
  }, 250);
  function close() {
    closed = true; version++; clearTimeout(startup); clearInterval(navigation); window.removeEventListener("message", onMessage); releaseScreenshotCapture(); agent.dispose(); releaseGrab(); ui.close(); delete window.__PLAYGROUND_GRABBER__;
  }
  window.__PLAYGROUND_GRABBER__ = { focus() { agent.receive({ type: "mode", mode: "off" }); ui.open(); ui.frame.focus(); }, close };
}

const currentScript = document.currentScript as HTMLScriptElement | null;
if (currentScript?.src) {
  try { installBookmarklet({ playground: currentScript.src }); } catch (error) { window.alert(`Playground grabber: ${error instanceof Error ? error.message : String(error)}`); }
}
