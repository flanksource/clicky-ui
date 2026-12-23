import type { IncomingMessage, ServerResponse } from "node:http";
import type { ErrorLogger, MiddlewareApp } from "./middleware";
import type { GavelEndpoint } from "./gavel-launch-server";
import { badRequest, describeError, HttpError, jsonRoute, readJsonBody, sendError, sendJson } from "./http";
import { gavelFetch, gavelRequest } from "./launch-client";
import { RepositoryDocuments } from "./repository-documents";
import { DOCUMENTS_ROUTE, GAVEL_ROUTE } from "../src/routes";
import type { DocumentRepository, RepositoryFolder } from "../src/documents/types";

const repositoryRequest = (endpoint: GavelEndpoint, path: string) =>
  gavelRequest<DocumentRepository>(endpoint, `/api/workspace/repository?${new URLSearchParams({ path })}`);

export async function authorizeDocumentDirectory({
  dir,
  endpoint,
  page,
}: {
  dir: string;
  endpoint: GavelEndpoint;
  page: string;
}): Promise<string> {
  const target = new RepositoryDocuments(dir).document(page);
  const repository = await repositoryRequest(endpoint, target.repository.root);
  if (repository.root !== target.repository.root)
    throw new HttpError("Document repository identity changed", 409);
  return repository.root;
}

async function documents(store: RepositoryDocuments, endpoint: GavelEndpoint, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://playground.local");
  if (url.pathname === "/repositories" && req.method === "GET") return sendJson(res, 200, store.all());
  if (url.pathname === "/repositories" && req.method === "POST") {
    const input = await readJsonBody(req);
    if (typeof input["path"] !== "string") throw badRequest("Repository path is required");
    return sendJson(res, 201, store.add(await repositoryRequest(endpoint, input["path"])));
  }
  if (url.pathname === "/folder" && req.method === "PUT") {
    const input = await readJsonBody(req);
    if (typeof input["id"] !== "string") throw badRequest("Repository id is required");
    store.folder(input["id"], input["folder"] as RepositoryFolder);
    return sendJson(res, 200, store.all());
  }
  if (url.pathname === "/target" && req.method === "GET")
    return sendJson(res, 200, store.document(url.searchParams.get("id") ?? ""));
  throw new HttpError("Unknown document operation", req.method === "GET" ? 404 : 405);
}

/**
 * Passes `/api/workspace/*` through to Gavel as it answers, event streams
 * included. Who may manage workspace access is decided by the request guard.
 */
async function proxy(endpoint: GavelEndpoint, req: IncomingMessage, res: ServerResponse, signal: AbortSignal): Promise<void> {
  const path = req.url ?? "/";
  const unknown = () => new HttpError("Unknown Gavel operation", 404);
  if (!path.startsWith("/api/workspace/")) throw unknown();
  const url = new URL(path, await endpoint.url());
  if (!url.pathname.startsWith("/api/workspace/")) throw unknown();
  const method = req.method ?? "GET";
  const headers: Record<string, string> = {};
  // Gavel accepts access changes only from its own origin.
  if (/^\/api\/workspace\/access(?:\/|$)/.test(url.pathname) && req.headers.origin) headers.Origin = url.origin;
  if (typeof req.headers["idempotency-key"] === "string") headers["Idempotency-Key"] = req.headers["idempotency-key"];
  const body = ["POST", "PUT"].includes(method) ? JSON.stringify(await readJsonBody(req)) : undefined;
  if (body) headers["Content-Type"] = "application/json";
  // A redirect is never followed: it could leave the paths checked above.
  const response = await gavelFetch(endpoint, url.pathname + url.search, { method, headers, signal, redirect: "manual", ...(body ? { body } : {}) });
  res.statusCode = response.status;
  for (const key of ["content-type", "cache-control", "content-security-policy", "x-content-type-options"]) {
    const value = response.headers.get(key);
    if (value) res.setHeader(key, value);
  }
  if (!response.body) {
    res.end();
    return;
  }
  res.flushHeaders();
  const reader = response.body.getReader();
  while (!signal.aborted) {
    const chunk = await reader.read();
    if (chunk.done) break;
    res.write(chunk.value);
  }
  res.end();
}

export function registerRepositoryDocumentsMiddleware({ middlewares, logger, dir, endpoint }: { middlewares: MiddlewareApp; logger: ErrorLogger; dir: string; endpoint: GavelEndpoint }): void {
  const store = new RepositoryDocuments(dir);
  middlewares.use(DOCUMENTS_ROUTE, jsonRoute(logger, "playground-documents", (req, res) => documents(store, endpoint, req, res)));
  middlewares.use(GAVEL_ROUTE, (req, res) => {
    const abort = new AbortController();
    res.once("close", () => abort.abort());
    proxy(endpoint, req, res, abort.signal).catch((cause: unknown) => {
      // The browser leaving an event stream is not a failure.
      if (abort.signal.aborted) return;
      if (res.headersSent) res.destroy(new Error(describeError(cause)));
      else sendError(logger, res, cause, "playground-gavel");
    });
  });
}
