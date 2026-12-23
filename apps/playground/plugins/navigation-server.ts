import { dirname, resolve, sep } from "node:path";
import type { Plugin } from "vite";
import type { ErrorLogger, MiddlewareApp } from "./middleware";
import { readStaticExports } from "./static-metadata";
import { NAVIGATION_ROUTE } from "../src/routes";
import { HttpError, jsonRoute, sendJson } from "./http";
import type { GavelEndpoint } from "./gavel-launch-server";
import { createNavigation, parseNavigationQuery } from "./navigation/service";
import type { PageMetaLoader } from "./navigation/sources";


/**
 * `GET /__playground/navigation`: every node of the sidebar tree (pages,
 * repository documents, external pages) with comment activity,
 * filter, sort, age and search applied on the server. See
 * `src/navigation/types.ts` for the contract.
 *
 * Page metadata is read statically from the same modules the browser uses.
 */
type NavigationOptions = {
  dir: string;
  pagesDir: string;
  endpoint: GavelEndpoint;
  loadMeta?: PageMetaLoader;
  metadataRoots?: string[];
};

export function registerNavigationMiddleware({ middlewares, logger, ...options }: NavigationOptions & { middlewares: MiddlewareApp; logger: ErrorLogger }) {
  const navigation = createNavigation({ ...options, loadMeta: options.loadMeta ?? (async file => readStaticExports({ file, roots: options.metadataRoots ?? [dirname(options.pagesDir)], names: ["meta"] })["meta"]) });
  middlewares.use(NAVIGATION_ROUTE, jsonRoute(logger, "playground-navigation", async (req, res) => {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      throw new HttpError("Navigation only supports GET", 405);
    }
    const url = new URL(req.url ?? "/", "http://playground.local");
    sendJson(res, 200, await navigation.children(parseNavigationQuery(url.searchParams)));
  }));
  return navigation;
}

export function playgroundNavigation(options: NavigationOptions): Plugin {
  return {
    name: "playground-navigation",
    configureServer(server) {
      const navigation = registerNavigationMiddleware({ ...options, middlewares: server.middlewares, logger: server.config.logger });
      const source = resolve(server.config.root, "src") + sep;
      const onChange = (_event: string, file: string) => {
        if (resolve(file).startsWith(source)) navigation.clearMeta();
      };
      server.watcher.on("all", onChange);
      server.httpServer?.once("close", () => server.watcher.off("all", onChange));
    },
  };
}
