import { realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import type { Plugin, ViteDevServer } from "vite";
import type { ErrorLogger, MiddlewareApp } from "./middleware";
import { sourceFile, sourceRoots, type SourceRoot } from "./source-roots";
import { directoryVocabulary } from "./vocabulary-directories";
import { registerCommentVocabulary } from "./vocabulary-registry";
import { describeError, sendJson } from "./http";
import { COMMENTS_ROUTE, VOCABULARIES_ROUTE, VOCABULARY_SOURCE_ROUTE } from "../src/routes";

/** A burst of file events reloads once. */
const RELOAD_DELAY_MS = 100;

export type VocabularyOptions = {
  middlewares: MiddlewareApp;
  logger: ErrorLogger;
  dir: string;
  roots: string[];
  sourceRoots: readonly SourceRoot[];
  pagesDir?: string;
  /** Watch these files too: a vocabulary page can import from outside its root. */
  watch?: (files: string[]) => void;
};

/** `changed` takes every file the host's watcher reports. */
export type Vocabularies = { changed(file: string): void; close(): void };

export function registerVocabulariesMiddleware({ middlewares, logger, dir, roots, sourceRoots: mappings, pagesDir, watch }: VocabularyOptions): Vocabularies {
  const registry = directoryVocabulary({ roots, sourceRoots: sourceRoots(mappings), ...(pagesDir ? { pagesDir } : {}) });
  const dispose = registerCommentVocabulary(dir, registry);
  const failed = (cause: unknown) => logger.error(`[playground-vocabularies] Vocabulary loading failed: ${describeError(cause)}`);
  const reload = () => registry.latest().then(() => watch?.(registry.sources()), failed);
  const loaded = reload();
  let timer: ReturnType<typeof setTimeout> | undefined;

  middlewares.use((request, response, next) => {
    const path = new URL(request.url ?? "/", "http://playground").pathname;
    // A comment posted while the server starts waits for the first load, not for a reload.
    if (path.startsWith(COMMENTS_ROUTE) && request.method !== "GET") return void loaded.then(() => next());
    if (path !== VOCABULARIES_ROUTE) return next();
    if (request.method !== "GET") return sendJson(response, 405, { error: "Vocabulary discovery requires GET" });
    void registry.latest().then(
      snapshot => sendJson(response, 200, snapshot),
      cause => sendJson(response, 500, { error: `Vocabulary loading failed: ${describeError(cause)}` }),
    );
  });

  return {
    changed(file) {
      if (!registry.changed(file)) return;
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), RELOAD_DELAY_MS);
    },
    close() {
      clearTimeout(timer);
      dispose();
    },
  };
}

/**
 * The dev server's side of vocabulary pages outside the app: maps their source
 * URLs to files and keeps `vocabVersion` on everything they import. `register`
 * connects the discovery route and the watcher.
 */
export function vocabularySources({ roots }: { roots: string[] }) {
  const directories = roots.map(root => realpathSync(resolve(root)));
  let mappings: SourceRoot[] = [];
  const plugin: Plugin = {
    name: "playground-vocabulary-sources",
    enforce: "pre",
    config() { return { resolve: { dedupe: ["react", "react-dom"] } }; },
    async resolveId(source, importer) {
      const file = sourceFile(source, mappings);
      if (file) return file + (source.includes("?") ? `?${source.split("?")[1]}` : "");
      const version = new URLSearchParams(importer?.split("?")[1]).get("vocabVersion");
      if (!version || (!source.startsWith(".") && !source.startsWith("/"))) return;
      const resolved = await this.resolve(source, importer!.split("?")[0], { skipSelf: true });
      if (resolved && mappings.some(root => resolved.id.startsWith(root.directory + sep))) {
        const query = (resolved.id.split("?")[1] ?? "").split("&").filter(part => part && !part.startsWith("vocabVersion="));
        query.push(`vocabVersion=${encodeURIComponent(version)}`);
        return `${resolved.id.split("?")[0]}?${query.join("&")}`;
      }
      return;
    },
    async load(id) {
      const [path, query] = id.split("?");
      if (!path!.endsWith(".json") || !new URLSearchParams(query).has("vocabVersion")) return;
      // Vite's native JSON transform skips ids carrying the vocabVersion query, so this plugin, which adds that query, loads them as JSON modules.
      const value: unknown = JSON.parse(await readFile(path!, "utf8"));
      const named = value && typeof value === "object" && !Array.isArray(value) ? Object.keys(value).filter(key => key !== "default") : [];
      return [
        `const json = ${JSON.stringify(value)};`, "export default json;",
        ...named.map((key, index) => `const json${index} = json[${JSON.stringify(key)}]; export { json${index} as ${JSON.stringify(key)} };`),
      ].join("\n");
    },
  };

  function register(server: ViteDevServer, options: { dir: string; pagesDir?: string }): Vocabularies {
    server.config.server.fs.allow.push(...directories);
    mappings = sourceRoots([...new Set([...directories, ...server.config.server.fs.allow])].map((directory, index) => ({ directory, url: `${VOCABULARY_SOURCE_ROUTE}${index}/` })));
    server.watcher.add([...directories, ...(options.pagesDir ? [options.pagesDir] : [])]);
    return registerVocabulariesMiddleware({
      ...options,
      middlewares: server.middlewares,
      logger: server.config.logger,
      roots: directories,
      sourceRoots: mappings,
      watch: files => server.watcher.add(files),
    });
  }

  return { plugin, register };
}

export function playgroundVocabularies({ dir, roots, pagesDir }: { dir: string; roots: string[]; pagesDir?: string }): Plugin {
  const sources = vocabularySources({ roots });
  let vocabularies: Vocabularies | undefined;
  return {
    ...sources.plugin,
    configureServer(server) {
      const registered = sources.register(server, { dir, ...(pagesDir ? { pagesDir } : {}) });
      vocabularies = registered;
      const onChange = (_event: string, file: string) => registered.changed(file);
      server.watcher.on("all", onChange);
      server.httpServer?.once("close", () => {
        server.watcher.off("all", onChange);
        registered.close();
      });
    },
    closeBundle() { vocabularies?.close(); },
  };
}
