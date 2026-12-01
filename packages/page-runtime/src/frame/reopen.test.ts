// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { exampleLock } from "../link/testing-fixtures.ts";
import type { FrameConfig } from "../schema.ts";
import { LINK_CONTEXT_HEADER } from "../sw/link-context.ts";
import { fetchFrameDocument, frameUrl, reopenedConfig, switchesInPlace, type FrameDocument } from "./reopen.ts";

const importMap = '{"imports":{"react":"/npm/react@18.3.1/index.js"}}';
const config = (page: string, extra: Partial<FrameConfig> = {}): FrameConfig => ({ page, entry: `/src/${page}`, lock: exampleLock(), profile: { packageOrigin: "https://packages.example" } as FrameConfig["profile"], runtimeVersion: "1", ...extra });
const document_ = (page: string, extra: Partial<FrameDocument> = {}): FrameDocument => ({ config: config(page), importMap, linked: false, ...extra });
const frameHtml = (value: FrameConfig, map = importMap) => `<!doctype html><html><head><script type="importmap">${map}</script><script type="application/json" id="page-runtime-config">${JSON.stringify(value)}</script></head><body><div id="root"></div></body></html>`;
afterEach(() => vi.unstubAllGlobals());

it("keeps the frame's query and session hash and names the page by its encoded path", () => {
  const url = frameUrl({ page: "reports/q 3.tsx", location: new URL("https://runtime.example/frame/old.tsx?case=a&runtime-opened=1#session=s&host=https%3A%2F%2Fhost.example") });
  expect(url.href).toBe("https://runtime.example/frame/reports/q%203.tsx?case=a&runtime-opened=1#session=s&host=https%3A%2F%2Fhost.example");
});

it.each([
  { name: "the same import map, policy and runtime", next: document_("b.tsx"), expected: true },
  { name: "a different import map", next: document_("b.tsx", { importMap: '{"imports":{"react":"/npm/react@19.0.0/index.js"}}' }), expected: false },
  { name: "a different package origin in the policy", next: document_("b.tsx", { config: config("b.tsx", { profile: { packageOrigin: "https://other.example" } as FrameConfig["profile"] }) }), expected: false },
  { name: "a different runtime version", next: document_("b.tsx", { config: config("b.tsx", { runtimeVersion: "2" }) }), expected: false },
  { name: "a link context frame", next: document_("b.tsx", { linked: true }), expected: false },
])("switches in place only for $name: $expected", ({ next, expected }) => {
  expect(switchesInPlace({ current: { config: config("a.tsx"), importMap }, next })).toBe(expected);
});

it("gives the next page's source modules a fresh revision and leaves library modules alone", () => {
  const next = config("b.tsx", { layout: "/src/layout.tsx" });
  const revised = reopenedConfig({ next, revision: "r1" });
  expect({ entry: new URL(revised.entry).pathname + new URL(revised.entry).search, layout: new URL(revised.layout!).search, imports: revised.lock.map }).toEqual({ entry: "/src/b.tsx?revision=r1", layout: "?revision=r1", imports: next.lock.map });
});

it("reads the config, import map and link context from the document the worker serves", async () => {
  const served = config("b.tsx");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(frameHtml(served), { headers: { [LINK_CONTEXT_HEADER]: "context-a" } })));
  expect(await fetchFrameDocument("b.tsx")).toEqual({ config: served, importMap, linked: true });
  expect(vi.mocked(fetch).mock.calls[0]![0]).toBe("/frame/b.tsx");
});

it("throws the runtime error a frame document carries instead of adopting a page that failed to resolve", async () => {
  const error = { phase: "link", file: "b.tsx", message: "b.tsx: forbidden-package is outside the library set" };
  vi.stubGlobal("fetch", vi.fn(async () => new Response(`<!doctype html><script type="application/json" id="page-runtime-error">${JSON.stringify(error)}</script>`, { status: 500, headers: { "x-page-runtime-error": error.phase } })));
  await expect(fetchFrameDocument("b.tsx")).rejects.toMatchObject({ message: error.message, pageRuntime: error });
});

it("fails when a served frame document has no page config", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("<!doctype html><html><body></body></html>")));
  await expect(fetchFrameDocument("b.tsx")).rejects.toThrow(/frame document for b\.tsx: HTTP 200 without a page config and import map/);
});

it("rejects ordinary HTTP errors before reading their bodies", async () => {
  const response = new Response("Unavailable", { status: 503 });
  vi.stubGlobal("fetch", vi.fn(async () => response));
  await expect(fetchFrameDocument("b.tsx")).rejects.toThrow(/frame document for b\.tsx: HTTP 503/);
  expect(response.bodyUsed).toBe(false);
});
