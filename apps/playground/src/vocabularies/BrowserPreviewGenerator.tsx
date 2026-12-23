import { useEffect, useRef, useState } from "react";
import { PageFrame, type PageBridge } from "@flanksource/page-runtime/host";
import { loadBrowserProject, prepareBrowserProject } from "../browser-mode/load-project";
import { localOverrides } from "../browser-mode/local-overrides";
import { readBrowserRuntime } from "../browser-mode/dependency-defaults";
import type { PreviewJob } from "./previews";

const offscreen = { position: "fixed", left: -20000, top: 0, width: 1280, height: 800 } as const;

type Theme = { theme: "light" | "dark"; density: "compact" | "comfortable" | "spacious" };
type Runtime = Awaited<ReturnType<typeof prepareBrowserProject>> & { project: Extract<Awaited<ReturnType<typeof loadBrowserProject>>["project"], { compatible: true }>; policy: import("@flanksource/page-runtime/schema").RuntimePolicy };

/** Captures a catalog's previews in a sandboxed page frame (browser mode, which has no page modules to import). */
export default function BrowserPreviewGenerator({ job, theme }: { job: PreviewJob; theme: Theme }) {
  const [runtime, setRuntime] = useState<Runtime | null>(null);
  const bridge = useRef<PageBridge | null>(null);
  const capturing = useRef(false);
  const readyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    let live = true;
    let connected: Awaited<ReturnType<typeof prepareBrowserProject>>["connected"] | undefined;
    readyTimer.current = setTimeout(() => job.reject(new Error(`Vocabulary frame readiness timed out: ${job.catalog.file}`)), 120000);
    void (async () => {
      await localOverrides.restore();
      const { project, profile, effective, local } = await loadBrowserProject({ slug: job.catalog.slug, browser: readBrowserRuntime(job.catalog.slug), overrides: localOverrides.getSnapshot() });
      if (!project.compatible) throw new Error(`${job.catalog.file}: ${project.issues.map(issue => issue.reason).join("; ")}`);
      if (effective.policy.pending.length) throw new Error(`${job.catalog.file}: dependency policy ${effective.policy.dependencies} rejects ${effective.policy.pending.map(item => item.name).join(", ")}; open the page to allow or declare them`);
      const prepared = await prepareBrowserProject({ project, profile, local });
      connected = prepared.connected;
      if (live) setRuntime({ ...prepared, project, policy: profile.policy }); else await connected.close();
    })().catch(job.reject);
    return () => { live = false; clearTimeout(readyTimer.current); if (connected) void connected.close().catch(job.reject); };
  }, [job]);
  if (!runtime) return null;
  return <PageFrame style={offscreen} aria-hidden="true" tabIndex={-1} title={`Generate ${job.catalog.alias} previews`} runtimeOrigin={location.origin} origin="same-origin-local" open={{ page: runtime.project.page, files: runtime.project.files, manifest: runtime.project.manifest, lock: runtime.lock, policy: runtime.policy }} theme={theme} data={{ ...theme, annotations: "hidden", showRejected: false }} onBridge={value => { bridge.current = value; }} onError={job.reject} onMessage={message => {
    if (message.type === "error") job.reject(new Error(message.error.message));
    if (message.type !== "status" || message.state !== "ready" || capturing.current) return;
    clearTimeout(readyTimer.current);
    capturing.current = true;
    if (!bridge.current) { job.reject(new Error("Vocabulary frame has no bridge")); return; }
    void bridge.current.request({ type: "capture-vocabulary" }, { timeoutMs: Math.max(60000, job.count * 2000) }).then(result => {
      if (result.message.type !== "vocabulary-previews") throw new Error(`Unexpected vocabulary capture response: ${result.message.type}`);
      job.resolve(result.message.images);
    }).catch(job.reject);
  }} />;
}
