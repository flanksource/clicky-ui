import { statSync } from "node:fs";
import { resolve, sep } from "node:path";
import type { Plugin } from "vite";
import type { ErrorLogger, MiddlewareApp } from "./middleware";
import { HttpError, jsonRoute, sendJson } from "./http";
import { listPages } from "./pages-store";
import { PAGE_ACTIVITY_ROUTE } from "../src/routes";

const ID = "virtual:playground-page-activity";
const RESOLVED = `\0${ID}`;

/** When each page last changed, by slug. */
export function pageUpdates(pagesDir: string): Record<string, string> {
  return Object.fromEntries(listPages(pagesDir).map(({ slug, files }) => [slug, statSync(files[0]!).mtime.toISOString()]));
}

export function playgroundPageActivity(pagesDir: string): Plugin {
  return {
    name: "playground-page-activity",
    resolveId: (id) => id === ID ? RESOLVED : undefined,
    load: (id) => id === RESOLVED ? `export default ${JSON.stringify(pageUpdates(pagesDir))}` : undefined,
    configureServer(server) {
      server.watcher.on("all", (_event, file) => {
        if (!resolve(file).startsWith(resolve(pagesDir) + sep)) return;
        const module = server.moduleGraph.getModuleById(RESOLVED);
        if (module) server.moduleGraph.invalidateModule(module);
      });
    },
  };
}

export function registerPageActivityMiddleware({ middlewares, logger, pagesDir }: { middlewares: MiddlewareApp; logger: ErrorLogger; pagesDir: string }): void {
  middlewares.use(PAGE_ACTIVITY_ROUTE, jsonRoute(logger, "playground-page-activity", (req, res) => {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      throw new HttpError("Page activity only supports GET", 405);
    }
    sendJson(res, 200, { updated: pageUpdates(pagesDir) });
  }));
}
