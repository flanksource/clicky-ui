// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerApi, type Api } from "./api";
import { productionMiddleware } from "./production-middleware";
import { DIST_ROUTE } from "../src/routes";

let workspace: string;
let origin: string;
let api: Api;
let close: () => Promise<void>;
const vocabularies = { changed: vi.fn(), close: vi.fn() };

beforeEach(async () => {
  mkdirSync(".tmp", { recursive: true });
  workspace = mkdtempSync(resolve(".tmp/api-"));
  const root = resolve(workspace, "apps/playground");
  mkdirSync(resolve(root, "src/pages"), { recursive: true });
  const app = productionMiddleware();
  api = registerApi({
    middlewares: app.middlewares,
    logger: { error: vi.fn() },
    root,
    env: { PLAYGROUND_GAVEL_URL: "http://127.0.0.1:1" },
    events: { created: vi.fn(), changed: vi.fn(), deleted: vi.fn(), folderCreated: vi.fn(), folderDeleted: vi.fn() },
    bookmarklet: { script: () => "window.bookmarklet = true;" },
    vocabularies: () => vocabularies,
    served: [DIST_ROUTE],
  });
  app.middlewares.use((request, response, next) => {
    if (!request.url?.startsWith(DIST_ROUTE)) return next();
    response.end("asset");
  });
  await new Promise<void>((done) => app.server.listen(0, "127.0.0.1", done));
  const address = app.server.address();
  if (!address || typeof address === "string") throw new Error("Missing API test address");
  origin = `http://127.0.0.1:${address.port}`;
  close = () => new Promise<void>((done, reject) => app.server.close((error) => (error ? reject(error) : done())));
});

afterEach(async () => {
  api?.close();
  await close?.();
  rmSync(workspace, { recursive: true, force: true });
});

it.each(["/__playground", "/__playground/nope", "/__playground/comment"])("answers a JSON 404 for %s instead of the app", async (path) => {
  const response = await fetch(origin + path);
  expect([response.status, response.headers.get("content-type"), await response.json()]).toEqual([
    404,
    "application/json; charset=utf-8",
    { error: expect.stringContaining("Unknown playground route GET /__playground") },
  ]);
});

it("serves the feature routes and leaves the host's own paths to the host", async () => {
  const status = async (path: string) => (await fetch(origin + path)).status;
  expect({
    schema: await status("/__playground/comments/schema"),
    activity: await status("/__playground/page-activity"),
    bookmarklet: await status("/__playground/bookmarklet.js"),
    preview: await status("/__playground/svg-preview"),
    asset: await (await fetch(`${origin}${DIST_ROUTE}assets/shell.js`)).text(),
  }).toEqual({ schema: 200, activity: 200, bookmarklet: 200, preview: 400, asset: "asset" });
});

it("passes changed files to what caches them and closes the vocabularies", () => {
  api.changed("/somewhere/file.tsx");
  api.close();
  expect([vocabularies.changed.mock.calls, vocabularies.close.mock.calls.length > 0]).toEqual([[["/somewhere/file.tsx"]], true]);
});
