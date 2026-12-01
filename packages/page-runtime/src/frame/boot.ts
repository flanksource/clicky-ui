import { randomUUID } from "@flanksource/clicky-ui/utils";
import type { BridgeEnvelope, FrameConfig, FrameMessage, HostMessage, JsonValue, RuntimeError, RuntimePhase, RuntimeProfile } from "../schema.ts";
import { createFrameBridge, workerRequest } from "./bridge.ts";
import { waitForReadiness } from "./readiness.ts";
import { exportHtml } from "./export.ts";
import { withExportRender } from "./export-page.ts";
import { runtimeError } from "../sw/errors.ts";
import { validateProfile } from "../sw/profile.ts";
import { validateFrameMessage } from "../host/validation.ts";
import { loadPageStyles, pageTailwind, preparePageStyles } from "./boot-styles.ts";
import type { PageAgent } from "./agent/index.ts";
import { PAGE_AGENT_URL } from "../sw/runtime-module.ts";
import { createFrameActivity } from "./activity.ts";
import { mountPage, type PageModule, type PageLayout, type ReactRuntime } from "./mount-page.ts";
import { frameRenderJobs } from "./render-job.ts";
import { fetchFrameDocument, frameUrl, reopenedConfig, revisedUrl, switchesInPlace } from "./reopen.ts";
import { mapRuntimeError, needsSourceMap, unmappedRuntimeError } from "./source-position.ts";

export type PageStyles = Awaited<ReturnType<typeof preparePageStyles>>;

function detail(error: unknown, phase: RuntimePhase, file: string): RuntimeError {
  if (error && typeof error === "object" && "pageRuntime" in error) return error.pageRuntime as RuntimeError;
  return runtimeError({ error, phase, file });
}

/** The page agent module is shared by every page of a frame: the entry's query selects it, a page switch's revision does not. */
function agentUrl(entry: string): string {
  const { searchParams } = new URL(entry, location.href);
  searchParams.delete("revision");
  const search = searchParams.toString();
  return `${PAGE_AGENT_URL}${search ? `?${search}` : ""}`;
}

export async function ensureController(options: { timeoutMs?: number } = {}): Promise<boolean> {
  if (!("serviceWorker" in navigator)) throw new Error("navigator.serviceWorker is unavailable");
  const controlled = navigator.serviceWorker.controller;
  await navigator.serviceWorker.register("/sw.js", { scope: "/frame/" });
  const registration = await withTimeout(navigator.serviceWorker.ready, options.timeoutMs ?? 15000, "service worker activation timeout");
  const active = registration.installing ?? registration.waiting ?? registration.active;
  if (!active) throw new Error("service worker registration has no active worker");
  if (active.state !== "activated") await withTimeout(new Promise<void>((resolve, reject) => active.addEventListener("statechange", () => {
    if (active.state === "activated") resolve();
    if (active.state === "redundant") reject(new Error("service worker installation failed"));
  })), options.timeoutMs ?? 15000, "service worker activation timeout");
  if (controlled && navigator.serviceWorker.controller === active) return true;
  const url = new URL(location.href);
  if (url.searchParams.has("runtime-reloaded")) throw new Error("service worker does not control frame after one reload");
  url.searchParams.set("runtime-reloaded", "1"); location.replace(url); return false;
}

export async function bootFrame(): Promise<void> {
  performance.mark("page-runtime:boot");
  let phase: RuntimePhase = "resolve";
  let config: FrameConfig | undefined;
  let lockAnnounced = false;
  const announceLock = () => { if (config && !lockAnnounced) { bridge.send({ type: "lock", lock: config.lock }); lockAnnounced = true; } };
  let ready = false;
  let agent: PageAgent | undefined;
  let styles: PageStyles | undefined;
  let unmount: (() => void) | undefined;
  let updateData: ((value: JsonValue) => Promise<void>) | undefined;
  let updateSources: ((files: Record<string, string | null>) => Promise<void>) | undefined;
  let latestData: JsonValue = null;
  let exportMount: ((module: PageModule, root: HTMLElement) => { mounted: Promise<void>; unmount: () => void }) | undefined;
  let receiveData!: (data: JsonValue) => void;
  let data!: Promise<JsonValue>;
  const awaitData = () => { data = new Promise<JsonValue>((resolve) => { receiveData = resolve; }); };
  awaitData();
  // Counts the pages this document has mounted, so an update still running for a page that was replaced cannot report it ready.
  let epoch = 0;
  const bridge = createFrameBridge({ receive: (envelope) => { void receive(envelope).catch((error: unknown) => report(error, envelope.id)); }, error: (error) => report(error) });
  const report = (error: unknown, re?: string) => {
    const found = detail(error, phase, config?.page ?? location.pathname);
    const send = (value: RuntimeError) => bridge.send({ type: "error", error: value }, re ? { re } : undefined);
    if (!needsSourceMap(error)) { send(found); return; }
    void mapRuntimeError({ error, detail: found }).then(send, (failure: unknown) => send(unmappedRuntimeError(found, failure)));
  };
  const activity = createFrameActivity({ send: (message) => bridge.send(message), error: report });
  let controlled = false; let activitySubscribed = false;
  let renderJobs: ReturnType<typeof frameRenderJobs> | undefined;
  const subscribeActivity = () => {
    if (activitySubscribed) return;
    activitySubscribed = true;
    void workerRequest({ message: "subscribe-activity", load: activity.load, navigationStart: activity.navigationStart }, 15000).catch(report);
  };
  let sizeObserver: ResizeObserver | undefined;
  const dispose = () => { ready = false; sizeObserver?.disconnect(); sizeObserver = undefined; unmount?.(); unmount = undefined; exportMount = undefined; agent?.dispose(); agent = undefined; styles?.stop(); styles = undefined; };
  window.addEventListener("pagehide", () => { activity.stop(); dispose(); bridge.dispose(); }, { once: true });
  async function receive(envelope: BridgeEnvelope) {
    const m = envelope.message;
    if (m.type === "prepare-render" || m.type === "render") {
      if (!renderJobs) throw new Error("render jobs are unavailable in this frame");
      bridge.send(await renderJobs(envelope), envelope.id ? { re: envelope.id } : undefined);
      return;
    }
    if (renderJobs) throw new Error("interactive messages are unavailable in a render frame");
    if (m.type === "open") {
      phase = "resolve";
      if (config && new URL(location.href).searchParams.has("runtime-opened")) { await reopen(m); return; }
      await workerRequest({ message: m }, 15000);
      const url = new URL(location.href);
      if (url.searchParams.has("runtime-opened")) location.reload();
      else { url.searchParams.set("runtime-opened", "1"); location.replace(url); }
    }
    else if (m.type === "sources") {
      if (!config || !updateSources) throw new Error("page is not mounted for source updates");
      ready = false; phase = "compile";
      performance.mark("page-runtime:sources");
      const mine = epoch;
      await workerRequest({ page: config.page, message: m }, 15000);
      if ("data" in m) latestData = m.data!;
      await updateSources(m.files);
      if (mine !== epoch) return;
      ready = true;
      bridge.send({ type: "status", state: "ready" }, envelope.id ? { re: envelope.id } : undefined);
    }
    else if (m.type === "reload") location.reload();
    else if (m.type === "theme") { document.documentElement.dataset.theme = m.theme; document.documentElement.dataset.density = m.density; }
    else if (m.type === "data") {
      latestData = m.data; receiveData(m.data);
      if (updateData) {
        ready = false; phase = "render";
        const mine = epoch;
        await updateData(m.data);
        if (mine !== epoch) return;
        ready = true;
        bridge.send({ type: "status", state: "ready" }, envelope.id ? { re: envelope.id } : undefined);
      }
    }
    else if (m.type === "mode" || m.type === "pick" || m.type === "page" || m.type === "pins" || m.type === "highlight" || m.type === "scroll" || m.type === "design-override" || m.type === "design-write" || m.type === "design-write-result" || m.type === "review-remove" || m.type === "review-list" || m.type === "review-select" || m.type === "review-visibility" || m.type === "review-action") {
      if (!agent) throw new Error("page agent is not ready");
      agent.receive(m);
    }
    else if (m.type === "capture-vocabulary") {
      const reference = envelope.id ? { re: envelope.id } : undefined;
      if (!ready || !agent) {
        bridge.send({ type: "error", error: { phase: "render", message: "page is not ready for vocabulary capture", file: config?.page ?? location.pathname } }, reference);
        return;
      }
      bridge.send(await agent.captureVocabulary({ ready }), reference);
    }
    else if (m.type === "export") {
      if (!ready || !config || !exportMount) throw new Error("page is not ready for export");
      const reference = envelope.id ? { re: envelope.id } : undefined;
      const root = document.getElementById("root");
      if (!(root instanceof HTMLElement)) throw new Error("frame root is missing");
      await withExportRender({ config, root, mount: exportMount, request: (message) => workerRequest(message, 15000), run: async () => {
        if (m.format === "print") { window.print(); bridge.send({ type: "status", state: "ready" }, reference); }
        else bridge.send({ type: "snapshot", html: await exportHtml() }, reference);
      } });
    }
  }
  /** Boots `config`'s page into the frame: first at document load, and again when the host opens another page in this live frame. */
  async function mountOpened() {
    if (!config) throw new Error("frame has no page configuration");
    bridge.send({ type: "status", state: "booting" });
    performance.mark("page-runtime:controlled");
    phase = "link";
    let rejectModule!: (error: Error) => void;
    const moduleFailure = new Promise<never>((_, reject) => { rejectModule = reject; });
    const workerError = (event: MessageEvent<unknown>) => {
      if (event.source !== navigator.serviceWorker.controller) return;
      if (!event.data || typeof event.data !== "object" || !("type" in event.data) || event.data.type !== "error") return;
      const message = validateFrameMessage(event.data);
      if (message.type === "error") rejectModule(Object.assign(new Error(message.error.message), { pageRuntime: message.error }));
    };
    navigator.serviceWorker.addEventListener("message", workerError);
    let pageModule: PageModule;
    let libraryStyles: Awaited<ReturnType<typeof loadPageStyles>>;
    let pageData: JsonValue;
    let agentModule: typeof import("./page-agent.js");
    let reactRuntime: ReactRuntime;
    try { [pageModule, libraryStyles, pageData, agentModule, reactRuntime] = await Promise.race([Promise.all([
      import(/* @vite-ignore */ config.entry) as Promise<PageModule>, loadPageStyles(config),
      withTimeout(data, config.profile.readinessTimeoutMs, "data bridge timeout"),
      import(/* @vite-ignore */ agentUrl(config.entry)) as Promise<typeof import("./page-agent.js")>,
      Promise.all([import("react"), import("react-dom/client"), import("react-dom")]),
    ]), moduleFailure]); }
    finally { navigator.serviceWorker.removeEventListener("message", workerError); }
    let layout = config.layout ? await import(/* @vite-ignore */ config.layout) as PageLayout : undefined;
    for (const module of [pageModule, layout]) if (module?.meta !== undefined && (module.meta === null || typeof module.meta !== "object" || Array.isArray(module.meta))) throw new Error(`${config.page}: meta must be an object`);
    performance.mark("page-runtime:module");
    performance.mark("page-runtime:libraries");
    activity.resolve(config, { react: reactRuntime[0].version, "react-dom": reactRuntime[2].version });
    if (typeof pageModule.default !== "function" && typeof pageModule.default !== "object") throw new Error(`${config.page}: missing default React component`);
    const styledModule = layout?.meta === undefined ? pageModule : { ...pageModule, meta: { ...layout.meta as object, ...pageModule.meta as object } };
    let pageStyles = await preparePageStyles({ config, styles: libraryStyles, module: styledModule, onError: (error) => { ready = false; report(error); }, onActivity: activity.tailwind });
    let dynamicStyles = pageTailwind({ module: styledModule, page: config.page });
    styles = pageStyles;
    performance.mark("page-runtime:styles");
    const pageRoot = document.getElementById("root");
    if (!(pageRoot instanceof HTMLElement)) throw new Error("frame root is missing");
    performance.mark("page-runtime:agent");
    const { startPageAgent, PageAgentProvider } = agentModule;
    agent = startPageAgent({ root: pageRoot, page: config.page, ...(config.lock.pageSources ? { pageSources: config.lock.pageSources } : {}), send: (message) => bridge.send(message), error: report });
    phase = "render";
    const pageAgent = agent; const runtime = reactRuntime;
    const wrap = (children: import("react").ReactNode) => runtime[0].createElement(PageAgentProvider, { agent: pageAgent, children });
    let reportedHeight: number | undefined;
    sizeObserver = new ResizeObserver(() => {
      const height = Math.ceil(pageRoot.getBoundingClientRect().height);
      if (height !== reportedHeight) { reportedHeight = height; bridge.send({ type: "size", height }); }
    });
    sizeObserver.observe(pageRoot);
    const send = (message: FrameMessage) => bridge.send(message);
    const mountedPage = mountPage({ module: pageModule, ...(layout ? { layout } : {}), runtime, data: pageData, file: config.page, root: pageRoot, wrap, send });
    updateSources = async (files) => {
      const revision = randomUUID();
      const revised = (path: string) => revisedUrl(path, revision);
      const paths = Object.keys(files);
      if (paths.length && paths.every(path => path.endsWith(".css"))) {
        await Promise.all(paths.map(async path => {
          const url = new URL(`/src/${path.split("/").map(encodeURIComponent).join("/")}`, location.href);
          const links = [...document.querySelectorAll<HTMLLinkElement>("link[data-page-runtime-stylesheet]")].filter(link => link.dataset.pageRuntimeStylesheet === url.pathname);
          if (files[path] === null) { for (const link of links) link.remove(); }
          else if (links.length) {
            url.searchParams.set("module", "");
            const module = await import(/* @vite-ignore */ revised(url.href)) as { default: Promise<CSSStyleSheet> };
            await module.default;
          }
        }));
        if (!updateData) throw new Error("page is not mounted for CSS updates");
        await updateData(latestData); return;
      }
      const entry = revised(config!.entry);
      const nextModule = await import(/* @vite-ignore */ entry) as PageModule;
      const nextLayout = config!.layout && Object.keys(files).some(path => path !== config!.page) ? await import(/* @vite-ignore */ revised(config!.layout)) as PageLayout : layout;
      for (const module of [nextModule, nextLayout]) if (module?.meta !== undefined && (module.meta === null || typeof module.meta !== "object" || Array.isArray(module.meta))) throw new Error(`${config!.page}: meta must be an object`);
      if (typeof nextModule.default !== "function" && typeof nextModule.default !== "object") throw new Error(`${config!.page}: missing default React component`);
      const nextStyled = { meta: { ...nextLayout?.meta as object, ...nextModule.meta as object } };
      const nextDynamic = pageTailwind({ module: nextStyled, page: config!.page });
      if (nextDynamic !== dynamicStyles) {
        const nextStyles = await preparePageStyles({ config: config!, styles: await loadPageStyles(config!), module: nextStyled, onError: report, onActivity: activity.tailwind });
        pageStyles.stop(); pageStyles = nextStyles; styles = nextStyles; dynamicStyles = nextDynamic;
      }
      phase = "render";
      await mountedPage.replace({ module: nextModule, ...(nextLayout ? { layout: nextLayout } : {}), data: latestData });
      pageModule = nextModule; layout = nextLayout; config!.entry = entry;
      if (config!.layout && nextLayout) config!.layout = revised(config!.layout);
      phase = "readiness";
      await waitForReadiness({ root: pageRoot, mounted: pageStyles.ready(), ...(pageModule.ready ? { hook: pageModule.ready } : {}), timeoutMs: config!.profile.readinessTimeoutMs, status: () => undefined });
      await pageStyles.ready(); activity.schedule();
    };
    updateData = async (value) => {
      await mountedPage.update(value);
      phase = "readiness";
      await waitForReadiness({ root: pageRoot, mounted: pageStyles.ready(), ...(pageModule.ready ? { hook: pageModule.ready } : {}), timeoutMs: config!.profile.readinessTimeoutMs, status: () => undefined });
      await pageStyles.ready();
      activity.schedule();
    };
    unmount = mountedPage.unmount;
    latestData = pageData;
    const page = config.page;
    exportMount = (module, root) => {
      if (typeof module.default !== "function" && typeof module.default !== "object") throw new Error(`${page}: export compile has no default React component`);
      return mountPage({ module, ...(layout ? { layout } : {}), runtime, data: latestData, file: page, root, wrap, send });
    };
    performance.mark("page-runtime:render");
    requestAnimationFrame(() => requestAnimationFrame(() => { performance.mark("page-runtime:visible"); subscribeActivity(); activity.schedule(); }));
    phase = "readiness";
    await waitForReadiness({ root: pageRoot, mounted: mountedPage.mounted.then(() => pageStyles.ready()), ...(pageModule.ready ? { hook: pageModule.ready } : {}), timeoutMs: config.profile.readinessTimeoutMs, status: (state) => { if (state !== "ready") bridge.send({ type: "status", state }); } });
    await pageStyles.ready();
    announceLock();
    ready = true;
    performance.mark("page-runtime:ready");
    bridge.send({ type: "status", state: "ready" });
    activity.schedule();
  }
  const failBoot = (error: unknown) => { if (controlled) subscribeActivity(); dispose(); announceLock(); report(error); };
  /**
   * Opens another page in this live frame. The worker stores the page and the frame adopts the document it would serve: when that
   * document's import map and policy match, the frame unmounts the old page and mounts the new one without reloading the document;
   * otherwise the frame navigates to the page's own `/frame/` URL.
   */
  async function reopen(m: Extract<HostMessage, { type: "open" }>) {
    const currentMap = document.querySelector('script[type="importmap"]')?.textContent;
    if (!config || !currentMap) throw new Error("frame has no page configuration to replace");
    await workerRequest({ message: m, activate: true }, 15000);
    const next = await fetchFrameDocument(m.page);
    const url = frameUrl({ page: m.page, location: new URL(location.href) });
    if (!switchesInPlace({ current: { config, importMap: currentMap }, next })) { location.replace(url); return; }
    epoch++; dispose(); updateData = undefined; updateSources = undefined;
    for (const link of document.querySelectorAll("link[data-page-runtime-stylesheet]")) link.remove();
    config = reopenedConfig({ next: next.config, revision: randomUUID() });
    lockAnnounced = false; awaitData();
    history.replaceState(history.state, "", url);
    try { await mountOpened(); } catch (error) { failBoot(error); }
  }
  try {
    const element = document.getElementById("page-runtime-config");
    if (element) config = JSON.parse(element.textContent!) as FrameConfig;
    let profile: RuntimeProfile;
    if (config) profile = validateProfile(config.profile);
    else {
      const profileResponse = await withTimeout(fetch("/profile.json", { cache: "no-store" }), 15000, "profile fetch timeout");
      if (!profileResponse.ok) throw new Error(`profile.json: HTTP ${profileResponse.status}`);
      profile = validateProfile(await profileResponse.json());
    }
    const host = new URLSearchParams(location.hash.slice(1)).get("host");
    if (!host || !profile.embedders.includes(host)) throw new Error(`host ${host} is not in profile.embedders`);
    const navigationError = document.getElementById("page-runtime-error");
    if (navigationError) {
      const error = JSON.parse(navigationError.textContent!) as RuntimeError;
      throw Object.assign(new Error(error.message), { pageRuntime: error });
    }
    if (!await ensureController({ timeoutMs: profile.readinessTimeoutMs })) { bridge.dispose(); return; }
    controlled = true;
    if (new URL(location.href).searchParams.has("render-job")) {
      if (!profile.renderJobs) throw new Error("render jobs are disabled in this runtime");
      renderJobs = frameRenderJobs(config);
      bridge.send({ type: "status", state: "connecting" });
      return;
    }
    if (!config || !new URL(location.href).searchParams.has("runtime-opened")) { bridge.send({ type: "status", state: "connecting" }); return; }
    await mountOpened();
  } catch (error) { failBoot(error); }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(message)), timeoutMs); })]); }
  finally { clearTimeout(timer); }
}
