import { existsSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import type { ErrorLogger, MiddlewareApp } from "./middleware";
import { writeFileAtomic } from "./files";
import { HttpError, jsonRoute, readBody, sendJson } from "./http";
import { EXPORTS_ROUTE } from "../src/routes";

const MAX_EXPORT_BYTES = 64 * 1024 * 1024;
const EXPORT_NAME = /^[A-Za-z0-9_-]+\.(svg|png|html)$/;
const CONTENT_TYPES = {
  svg: "image/svg+xml",
  png: "image/png",
  html: "text/html; charset=utf-8",
} as const;

function exportPath(dir: string, name: string): string {
  if (!EXPORT_NAME.test(name))
    throw new HttpError(
      `export name ${JSON.stringify(name)} must match ${EXPORT_NAME}`,
      400,
    );
  return join(dir, "exports", name);
}

// storeExport replaces the named export, so a re-copied link always serves the
// latest render of that element.
export function storeExport(dir: string, name: string, body: Buffer): string {
  const file = exportPath(dir, name);
  if (body.byteLength === 0 || body.byteLength > MAX_EXPORT_BYTES)
    throw new HttpError(
      `export must be between 1 byte and ${MAX_EXPORT_BYTES} bytes`,
      400,
    );
  writeFileAtomic(file, body);
  return `${EXPORTS_ROUTE}/${name}`;
}

export function serveExport(
  dir: string,
  name: string,
  res: ServerResponse,
): void {
  const file = exportPath(dir, name);
  if (!existsSync(file))
    throw new HttpError(`export ${JSON.stringify(name)} not found`, 404);
  const body = readFileSync(file);
  const extension = name.split(".").at(-1) as keyof typeof CONTENT_TYPES;
  res.statusCode = 200;
  res.setHeader("Content-Type", CONTENT_TYPES[extension]);
  res.setHeader("Content-Length", body.byteLength);
  res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
  res.setHeader("Cache-Control", "no-store");
  res.end(body);
}

async function handle(dir: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const name = new URL(req.url ?? "/", "http://playground.local").pathname
    .split("/")
    .filter(Boolean)
    .join("/");
  if (req.method === "GET") return serveExport(dir, name, res);
  if (req.method !== "PUT") throw new HttpError(`${req.method} ${EXPORTS_ROUTE} is not supported`, 405);
  sendJson(res, 200, { url: storeExport(dir, name, await readBody(req, { limit: MAX_EXPORT_BYTES })) });
}

/**
 * Stores rendered review exports under `<dir>/exports` and serves each one at
 * a stable download URL, so a copied link downloads the file directly.
 */
export function registerExportsMiddleware({ middlewares, logger, dir }: { middlewares: MiddlewareApp; logger: ErrorLogger; dir: string }): void {
  middlewares.use(EXPORTS_ROUTE, jsonRoute(logger, "playground-exports", (req, res) => handle(dir, req, res)));
}
