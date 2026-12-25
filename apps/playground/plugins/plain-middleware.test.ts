// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { configureComments } from "./comments-client";
import { registerCommentsMiddleware } from "./comments-server";
import { createAgentRuns, registerAgentRunsMiddleware } from "./agent-runs-server";
import { createPromptRuns, registerPromptRunsMiddleware } from "./prompt-runs-server";
import { registerNavigationMiddleware } from "./navigation-server";
import { registerSourcesMiddleware } from "./sources-server";
import { registerVisualEditsMiddleware } from "./visual-edits-server";
import { registerExportsMiddleware } from "./exports-server";
import { registerBlameMiddleware } from "./blame-server";
import { registerConnectionsMiddleware } from "./connections-server";
import { registerRuntimeProfilesMiddleware } from "./runtime-profiles-server";
import { registerWorkspaceFilesMiddleware } from "./workspace-files-server";
import { registerRepositoryDocumentsMiddleware } from "./repository-documents-server";
import { registerBookmarkletMiddleware } from "./bookmarklet-middleware";
import { registerPageActivityMiddleware } from "./page-activity";
import { fixedGavel } from "./gavel-launch-server";
import { registerVocabulariesMiddleware } from "./vocabularies-server";

vi.mock("vite", () => { throw new Error("Plain API middleware loaded the Vite runtime"); });

type Handler = (request: IncomingMessage, response: ServerResponse, next: (error?: unknown) => void) => void;
const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });

async function fixture() {
  mkdirSync(".tmp", { recursive: true });
  const dir = mkdtempSync(resolve(".tmp/plain-middleware-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  const pagesDir = join(dir, "pages");
  mkdirSync(pagesDir);
  writeFileSync(join(pagesDir, "welcome.tsx"), "export default () => null;");
  const routes: { route: string; handler: Handler }[] = [];
  const middlewares = { use(route: string | Handler, handler?: Handler) {
    routes.push(typeof route === "string" ? { route, handler: handler! } : { route: "", handler: route });
    return this;
  } };
  const server = createServer((request, response) => {
    let index = 0;
    const dispatch = (error?: unknown) => {
      if (error) { response.statusCode = 500; response.end(String(error)); return; }
      const entry = routes[index++];
      if (!entry) { response.statusCode = 404; response.end("unhandled"); return; }
      const url = request.url!;
      if (!url.startsWith(entry.route)) return dispatch();
      request.url = url.slice(entry.route.length) || "/";
      entry.handler(request, response, (cause) => { request.url = url; dispatch(cause); });
    };
    dispatch();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  cleanups.push(() => new Promise<void>((done, reject) => server.close((error) => error ? reject(error) : done())));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing plain middleware test address");
  return { dir, pagesDir, middlewares, logger: { error: vi.fn() }, origin: `http://127.0.0.1:${address.port}` };
}

it("mounts every API without a Vite server and preserves routing and validation", async () => {
  const options = await fixture();
  const { origin, dir } = options;
  const endpoint = fixedGavel("http://127.0.0.1:1");
  const events = { created: vi.fn(), changed: vi.fn(), deleted: vi.fn(), folderCreated: vi.fn(), folderDeleted: vi.fn() };
  const runs = createAgentRuns({ dir, captainURL: "http://127.0.0.1:1", cwd: dir, skillPath: "unused" });
  const prompts = createPromptRuns({ dir, workspace: dir, endpoint });
  registerAgentRunsMiddleware({ ...options, runs });
  registerPromptRunsMiddleware({ ...options, runs: prompts });
  registerCommentsMiddleware({ ...options });
  registerNavigationMiddleware({ ...options, endpoint });
  registerSourcesMiddleware({ ...options, commentsDir: dir, workspaceRoot: dir, events });
  registerVisualEditsMiddleware({ ...options, workspaceRoot: dir, changed: events.changed });
  registerExportsMiddleware(options);
  registerBlameMiddleware({ ...options, cwd: dir });
  registerConnectionsMiddleware({ ...options, gavel: endpoint, captainURL: "http://127.0.0.1:1" });
  registerRuntimeProfilesMiddleware({ ...options, whoamiURL: "unused", permissionsURL: "unused", resolveURL: "unused", presetsResolveURL: "unused" });
  registerWorkspaceFilesMiddleware({ ...options, cwd: dir });
  registerRepositoryDocumentsMiddleware({ ...options, endpoint });
  registerBookmarkletMiddleware({ ...options, script: () => "window.bookmarklet = true;" });
  registerPageActivityMiddleware(options);
  const routes = [
    ["agent-sessions", "POST"], ["prompts", "POST"], ["comments", "PUT"],
    ["navigation", "POST"], ["sources", "OPTIONS"], ["visual-edits", "GET"],
    ["exports/test.svg", "POST"], ["blame", "POST"],
    ["connections", "POST"], ["runtime-profiles/models", "POST"],
    ["workspace-files", "POST"], ["documents", "DELETE"], ["page-activity", "POST"],
  ];
  for (const [route, method] of routes) {
    const response = await fetch(`${origin}/__playground/${route}`, { method: method! });
    expect({ route, status: response.status, error: (await response.json()).error }).toEqual({ route, status: 405, error: expect.any(String) });
  }
  expect((await fetch(`${origin}/__playground/comments/schema`)).status).toBe(200);
  expect((await fetch(`${origin}/__playground/agent-sessions`)).status).toBe(200);
  for (const route of ["lint", "document-problems", "documents/scope", "gavel/api/runs", "gavel/api/launch/linters"]) {
    expect((await fetch(`${origin}/__playground/${route}`)).status, route).toBe(404);
  }
  expect(await (await fetch(`${origin}/__playground/sources?slug=welcome`)).json()).toMatchObject({ slug: "welcome", source: "export default () => null;" });
  expect((await fetch(`${origin}/__playground/sources?slug=welcome`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: "export default () => <main />;" }) })).status).toBe(200);
  expect(events.changed).toHaveBeenCalledWith(join(dir, "pages/welcome.tsx"));
  expect((await fetch(`${origin}/__playground/exports/shape.svg`, { method: "PUT", body: "<svg />" })).status).toBe(200);
  expect(await (await fetch(`${origin}/__playground/exports/shape.svg`)).text()).toBe("<svg />");
  expect(await (await fetch(`${origin}/__playground/documents/repositories`)).json()).toEqual([]);
  expect(await (await fetch(`${origin}/__playground/external-pages`)).json()).toEqual({ pages: [] });
  expect((await fetch(`${origin}/__playground/page-activity`)).status).toBe(200);
  expect((await fetch(`${origin}/unclaimed`)).status).toBe(404);
});

it("requests an attachment from Gavel by its ids, whatever they contain", async () => {
  const options = await fixture();
  const requested: string[] = [];
  const gavel = createServer((request, response) => { requested.push(request.url!); response.end("bytes"); });
  await new Promise<void>((done) => gavel.listen(0, "127.0.0.1", done));
  cleanups.push(() => new Promise<void>((done, reject) => gavel.close((error) => error ? reject(error) : done())));
  const { port } = gavel.address() as AddressInfo;
  configureComments({ dir: options.dir, workspace: options.dir, project: "test", endpoint: fixedGavel(`http://127.0.0.1:${port}`) });
  registerCommentsMiddleware({ ...options });
  const attachments = `${options.origin}/__playground/comments/thread/attachments`;

  expect(await (await fetch(`${attachments}/shot-1`)).text()).toBe("bytes");
  expect(await (await fetch(`${attachments}/..%2F..%2Fprojects%3Fa`)).text()).toBe("bytes");

  expect(requested).toEqual(["shot-1", "..%2F..%2Fprojects%3Fa"].map((id) => `/api/v1/comments/thread/attachments/${id}`));
});

it("logs an unexpected visual edit failure and answers 500 without its details", async () => {
  const options = await fixture();
  mkdirSync(join(options.pagesDir, "broken.tsx"));
  registerVisualEditsMiddleware({ ...options, workspaceRoot: options.dir, changed: vi.fn() });

  const response = await fetch(`${options.origin}/__playground/visual-edits`, {
    method: "POST",
    body: JSON.stringify({ page: "broken", source: "broken.tsx:1:1#0@0123456789ab", edit: { kind: "delete" } }),
  });

  expect({ status: response.status, body: await response.json() }).toEqual({
    status: 500,
    body: { status: "invalid", error: "the visual edit failed unexpectedly; the playground server log has the cause" },
  });
  expect(options.logger.error).toHaveBeenCalledWith(expect.stringContaining(`cannot read ${join(options.pagesDir, "broken.tsx")}`));
});

it("reads vocabulary metadata through plain middleware and declares runtime source URLs", async () => {
  const options = await fixture();
  const vocabularies = join(options.dir, "vocabs");
  const vocabulary = join(vocabularies, "shapes");
  mkdirSync(vocabulary, { recursive: true });
  const item = { type: "shape", id: "circle", label: "Circle", description: "Round node", references: ["shapes.md"] };
  const declare = (items: string) => writeFileSync(join(vocabulary, "index.tsx"), `throw new Error('page executed'); export const vocabulary = {alias:'shapes', instructions:'Read shapes as geometry.', items:${items}}; export default () => <div />;`);
  declare(JSON.stringify([item]));
  const loader = registerVocabulariesMiddleware({ ...options, roots: [vocabularies], sourceRoots: [{ directory: options.dir, url: "/runtime/sources/" }] });
  cleanups.push(loader.close);
  const response = await fetch(`${options.origin}/__playground/vocabularies`);
  const snapshot = await response.json();
  expect({ status: response.status, items: snapshot.items, catalogs: snapshot.catalogs }).toEqual({
    status: 200,
    items: [{ ...item, catalog: "shapes" }],
    catalogs: [{ alias: "shapes", slug: "vocabularies/shapes", file: "vocabs/shapes/index.tsx", instructions: "Read shapes as geometry.", page: expect.stringMatching(/^\/runtime\/sources\/vocabs\/shapes\/index\.tsx\?vocabVersion=[a-f0-9]{20}$/), previewRevision: expect.stringMatching(/^[a-f0-9]{20}$/) }],
  });
  expect((await fetch(`${options.origin}/__playground/vocabularies`, { method: "POST" })).status).toBe(405);
  expect((await fetch(`${options.origin}/unclaimed`)).status).toBe(404);
  declare("fetch('/untrusted')");
  loader.changed(join(vocabulary, "index.tsx"));
  // Comment routes are not held up by a bad page; discovery reports it.
  expect((await fetch(`${options.origin}/__playground/comments/schema`)).status).toBe(404);
  const invalid = await fetch(`${options.origin}/__playground/vocabularies`);
  expect({ status: invalid.status, error: (await invalid.json()).error }).toEqual({ status: 500, error: expect.stringContaining("metadata") });
});
