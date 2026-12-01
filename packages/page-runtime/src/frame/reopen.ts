import type { FrameConfig, RuntimeError } from "../schema.ts";
import { LINK_CONTEXT_HEADER } from "../sw/link-context.ts";

/** The frame document the worker serves for a page, reduced to what a live frame needs to adopt that page. */
export type FrameDocument = { config: FrameConfig; importMap: string; linked: boolean };

async function readFrameResponse(response: Response): Promise<Document> {
  const parsed = new DOMParser().parseFromString(await response.text(), "text/html");
  const failure = parsed.querySelector("#page-runtime-error")?.textContent;
  if (failure) {
    const error = JSON.parse(failure) as RuntimeError;
    throw Object.assign(new Error(error.message), { pageRuntime: error });
  }
  return parsed;
}

/** The `/frame/` URL of a page, keeping the frame's current query and its hash (the host's session). */
export function frameUrl(options: { page: string; location: URL }): URL {
  const url = new URL(options.location);
  url.pathname = `/frame/${options.page.split("/").map(encodeURIComponent).join("/")}`;
  url.searchParams.set("runtime-opened", "1");
  return url;
}

/** Fetches and reads the frame document the worker serves for `page`; a document that carries a runtime error throws it. */
export async function fetchFrameDocument(page: string): Promise<FrameDocument> {
  const url = frameUrl({ page, location: new URL(location.href) });
  const response = await fetch(url.pathname, { cache: "no-store" });
  const invalidDocument = () => new Error(`frame document for ${page}: HTTP ${response.status} without a page config and import map`);
  if (!response.ok) {
    if (response.headers.has("x-page-runtime-error")) await readFrameResponse(response);
    throw invalidDocument();
  }
  const parsed = await readFrameResponse(response);
  const embedded = (selector: string) => parsed.querySelector(selector)?.textContent;
  const config = embedded("#page-runtime-config"); const importMap = embedded('script[type="importmap"]');
  if (!config || !importMap) throw invalidDocument();
  return { config: JSON.parse(config) as FrameConfig, importMap, linked: response.headers.has(LINK_CONTEXT_HEADER) };
}

/**
 * Whether a live frame can render the document's page without reloading. The import map is fixed once the frame has loaded a
 * module, and the frame's policy, runtime version and link context come from its document, so all of them must be unchanged.
 */
export function switchesInPlace(options: { current: { config: FrameConfig; importMap: string }; next: FrameDocument }): boolean {
  const { current, next } = options;
  return !next.linked && next.importMap === current.importMap && next.config.runtimeVersion === current.config.runtimeVersion && JSON.stringify(next.config.profile) === JSON.stringify(current.config.profile);
}

/** Points a module URL at a fresh revision, so a page switch re-evaluates source modules the previous page already loaded. */
export function revisedUrl(path: string, revision: string): string {
  const url = new URL(path, location.href);
  url.searchParams.set("revision", revision);
  return url.href;
}

/** The config a live frame mounts for another page: its source modules carry `revision` so none is reused from the page it replaces. */
export function reopenedConfig(options: { next: FrameConfig; revision: string }): FrameConfig {
  const { next, revision } = options;
  return { ...next, entry: revisedUrl(next.entry, revision), ...(next.layout ? { layout: revisedUrl(next.layout, revision) } : {}) };
}
