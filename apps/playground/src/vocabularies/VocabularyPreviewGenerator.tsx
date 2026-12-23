import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from "react";
import { ErrorWrapper, useDensity, useTheme } from "@flanksource/clicky-ui";
import { captureVocabularyPreviews } from "@flanksource/clicky-ui/comments";
import type { PreviewJob } from "./previews";

const BrowserPreviewGenerator = lazy(() => import("./BrowserPreviewGenerator"));
const offscreen = { position: "fixed", left: -20000, top: 0, width: 1280, height: 800 } as const;

export function VocabularyPreviewGenerator({ job }: { job: PreviewJob }) {
  const { resolvedTheme } = useTheme();
  const { density } = useDensity();
  return import.meta.env.PLAYGROUND_BROWSER_MODE
    ? <ErrorWrapper onError={job.reject} renderFallback={() => null}><Suspense fallback={null}><BrowserPreviewGenerator job={job} theme={{ theme: resolvedTheme, density }} /></Suspense></ErrorWrapper>
    : <DevGenerator job={job} />;
}

function DevGenerator({ job }: { job: PreviewJob }) {
  const root = useRef<HTMLDivElement>(null);
  const [Page, setPage] = useState<ComponentType | null>(null);
  useEffect(() => {
    let live = true;
    void import(/* @vite-ignore */ job.catalog.page).then(module => {
      if (typeof module.default !== "function") throw new Error(`${job.catalog.file} requires a default page component`);
      if (live) setPage(() => module.default);
    }).catch(job.reject);
    return () => { live = false; };
  }, [job]);
  useEffect(() => {
    if (!Page || !root.current) return;
    const container = root.current;
    let live = true;
    const controller = new AbortController();
    const timer = setTimeout(() => { controller.abort(); job.reject(new Error(`Vocabulary capture timed out: ${job.catalog.file}`)); }, Math.max(60000, job.count * 2000));
    void settle(container, controller.signal).then(() => captureVocabularyPreviews(container)).then(images => { if (live) job.resolve(images); }).catch(error => { if (live) job.reject(error); }).finally(() => clearTimeout(timer));
    return () => { live = false; controller.abort(); clearTimeout(timer); };
  }, [Page, job]);
  return <div style={offscreen} aria-hidden="true" tabIndex={-1} ref={root}><ErrorWrapper onError={job.reject} renderFallback={() => null}>{Page && <Page />}</ErrorWrapper></div>;
}

async function settle(root: HTMLElement, signal: AbortSignal) {
  await document.fonts.ready;
  let changed = performance.now();
  const observer = new MutationObserver(() => { changed = performance.now(); });
  observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
  try {
    while (!signal.aborted) {
      const error = root.querySelector("[data-facet-error]");
      if (error) throw new Error(error.getAttribute("data-facet-error")!);
      const diagrams = [...root.querySelectorAll("[data-facet-diagram]")].every(element => element.getAttribute("data-facet-ready") === "true");
      const arrows = [...root.querySelectorAll("[data-facet-arrow]")].every(element => element.getAttribute("data-facet-arrow-ready") === "true");
      if (diagrams && arrows && performance.now() - changed >= 300) return;
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
    throw new Error("Vocabulary generation cancelled");
  } finally { observer.disconnect(); }
}
