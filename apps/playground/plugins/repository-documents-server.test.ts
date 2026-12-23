// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { resolve } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fixedGavel } from "./gavel-launch-server";
import { productionMiddleware } from "./production-middleware";
import { registerRepositoryDocumentsMiddleware } from "./repository-documents-server";
import { requestGuard } from "./request-guard";

let dir: string;
let origin: string;
let gavelOrigin: string;
let servers: Server[] = [];
const received: { url: string; headers: IncomingHttpHeaders }[] = [];
const closedStreams: string[] = [];

async function listen(server: Server): Promise<string> {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  servers.push(server);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server has no address");
  return `http://127.0.0.1:${address.port}`;
}

beforeEach(async () => {
  mkdirSync(resolve(".tmp"), { recursive: true });
  dir = mkdtempSync(resolve(".tmp/workspace-proxy-"));
  received.length = 0;
  closedStreams.length = 0;
  gavelOrigin = await listen(createServer((req, res) => {
    received.push({ url: req.url!, headers: req.headers });
    if (req.url === "/api/workspace/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
      res.write("event: change\ndata: 1\n\n");
      res.once("close", () => closedStreams.push(req.url!));
      return;
    }
    if (req.url === "/api/workspace//moved") {
      res.writeHead(301, { Location: "/api/launch/lint" }).end();
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ roots: [] }));
  }));
  const app = productionMiddleware();
  app.middlewares.use(requestGuard({ allowLanWrites: false }));
  registerRepositoryDocumentsMiddleware({ middlewares: app.middlewares, logger: { error: vi.fn() }, dir, endpoint: fixedGavel(gavelOrigin) });
  origin = await listen(app.server);
});

afterEach(async () => {
  for (const server of servers) server.closeAllConnections();
  await Promise.all(servers.map((server) => new Promise<void>((done) => server.close(() => done()))));
  servers = [];
  rmSync(dir, { recursive: true, force: true });
});

const gavel = (path: string, init?: RequestInit) => fetch(`${origin}/__playground/gavel${path}`, init);

it("rejects cross-origin workspace access before proxying and presents Gavel's own origin", async () => {
  const denied = await gavel("/api/workspace/access", { headers: { Origin: "https://evil.example" } });
  expect(denied.status).toBe(403);
  expect(received).toEqual([]);

  const allowed = await gavel("/api/workspace/access", { headers: { Origin: origin } });
  expect([allowed.status, received.map((request) => request.headers.origin)]).toEqual([200, [gavelOrigin]]);
});

it("passes the workspace event stream through as it arrives and closes it with the browser", async () => {
  const leaving = new AbortController();
  const response = await gavel("/api/workspace/events", { signal: leaving.signal });
  expect([response.status, response.headers.get("content-type")]).toEqual([200, "text/event-stream"]);

  // Gavel keeps the stream open, so a proxy that buffers would never deliver this.
  const { value } = await response.body!.getReader().read();
  expect(new TextDecoder().decode(value)).toBe("event: change\ndata: 1\n\n");

  leaving.abort();
  await vi.waitFor(() => expect(closedStreams).toEqual(["/api/workspace/events"]));
});

it("does not follow a redirect out of the workspace API", async () => {
  const response = await gavel("/api/workspace//moved", { redirect: "manual" });
  expect([response.status, response.headers.get("location")]).toEqual([301, null]);
  expect(received.map((request) => request.url)).toEqual(["/api/workspace//moved"]);
});

it.each(["/api/launch/lint", "/api/workspace/../launch/lint"])("does not proxy %s", async (path) => {
  const response = await gavel(path);
  expect([response.status, received]).toEqual([404, []]);
});
