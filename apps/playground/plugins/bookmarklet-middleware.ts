import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import type { ErrorLogger, Middleware, MiddlewareApp } from "./middleware";
import { externalUrl } from "../src/bookmarklet/model";
import { BOOKMARKLET_ROUTE, EXTERNAL_PAGES_ROUTE } from "../src/routes";
import { associateExternalPage, readExternalPages } from "./external-pages-store";
import { badRequest, HttpError, readJsonBody, sendError, sendJson, validated } from "./http";

/** The request guard keeps this to this machine: it reads a file off its disk. */
const EXTERNAL_HTML_ROUTE = `${EXTERNAL_PAGES_ROUTE}/html`;

function externalHtml(dir: string, url: URL, req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== "GET") throw new HttpError("Expected GET", 405);
  const page = readExternalPages(dir).find((entry) => entry.id === url.searchParams.get("page"));
  const source = url.searchParams.get("url");
  if (!page || !source || !page.urls.includes(source)) throw new HttpError("Registered external page not found", 404);
  const file = new URL(source);
  if (file.protocol !== "file:" || !/\.html?$/i.test(file.pathname)) throw badRequest("Expected a registered local HTML file");
  let html: string;
  try {
    html = readFileSync(validated(() => fileURLToPath(file)), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    throw new HttpError(`${source} no longer exists`, 404);
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Security-Policy", "sandbox allow-scripts");
  res.end(html);
}

async function externalPages(dir: string, url: URL, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method === "POST") return sendJson(res, 200, { page: associateExternalPage(dir, await readJsonBody(req)) });
  if (req.method !== "GET") throw new HttpError("Expected GET or POST", 405);
  const pages = readExternalPages(dir);
  const input = url.searchParams.get("url");
  if (input === null) return sendJson(res, 200, { pages });
  const target = validated(() => externalUrl(input));
  sendJson(res, 200, {
    page: pages.find((page) => page.urls.includes(target.url)) ?? null,
    candidates: pages.filter((page) => page.base === target.base),
  });
}

export function registerBookmarkletMiddleware(options: {
  middlewares: MiddlewareApp;
  logger: ErrorLogger;
  dir: string;
  script: () => string;
  bundleError?: () => string | undefined;
}): void {
  const middleware: Middleware = (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://playground.local");
    if (url.pathname === BOOKMARKLET_ROUTE) {
      const code = options.script();
      if (!code) return sendJson(res, 503, { error: options.bundleError?.() ?? "Bookmarklet bundle is not ready" });
      res.setHeader("Content-Type", "text/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(code);
      return;
    }
    const handler = url.pathname === EXTERNAL_HTML_ROUTE ? externalHtml : url.pathname === EXTERNAL_PAGES_ROUTE ? externalPages : undefined;
    if (!handler) return next();
    new Promise<void>((done) => done(handler(options.dir, url, req, res))).catch((error: unknown) => sendError(options.logger, res, error, "playground-bookmarklet"));
  };
  options.middlewares.use(middleware);
}
