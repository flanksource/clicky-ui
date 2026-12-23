import { resolve } from "node:path";
import type { Plugin, ViteDevServer } from "vite";

import { createAgentRuns, registerAgentRunsMiddleware } from "./agent-runs-server";
import { registerBlameMiddleware } from "./blame-server";
import { registerBookmarkletMiddleware } from "./bookmarklet-middleware";
import { bookmarkletBundle } from "./bookmarklet-server";
import { configureComments } from "./comments-client";
import { registerCommentsMiddleware } from "./comments-server";
import { registerConnectionsMiddleware } from "./connections-server";
import { registerExportsMiddleware } from "./exports-server";
import { fixedGavel } from "./gavel-launch-server";
import { sendJson } from "./http";
import type { ErrorLogger, MiddlewareApp } from "./middleware";
import { registerNavigationMiddleware } from "./navigation-server";
import { registerPageActivityMiddleware } from "./page-activity";
import { createPromptRuns, registerPromptRunsMiddleware } from "./prompt-runs-server";
import { registerRepositoryDocumentsMiddleware } from "./repository-documents-server";
import { lanWritesAllowed, requestGuard } from "./request-guard";
import { registerRuntimeProfilesMiddleware } from "./runtime-profiles-server";
import { registerSourcesMiddleware, type SourceEvents } from "./sources-server";
import { registerSvgPreviewMiddleware } from "./svg-preview";
import { registerVisualEditsMiddleware } from "./visual-edits-server";
import { vocabularySources, type Vocabularies } from "./vocabularies-server";
import { registerWorkspaceFilesMiddleware } from "./workspace-files-server";
import { PLAYGROUND_PREFIX, VOCABULARY_SOURCE_ROUTE } from "../src/routes";

export type ApiOptions = {
  middlewares: MiddlewareApp;
  logger: ErrorLogger;
  /** The playground app directory. */
  root: string;
  /** The `PLAYGROUND_*` environment. */
  env: Record<string, string>;
  /** Directories page metadata may be read from; defaults to `src`. */
  metadataRoots?: string[];
  /** How a write reaches the host's module graph. */
  events: SourceEvents;
  bookmarklet: { script(): string; bundleError?(): string | undefined };
  /** Mounts vocabulary discovery; the host decides how its pages are served. */
  vocabularies(): Vocabularies;
  /** Paths under `/__playground` that the host answers itself. */
  served: string[];
};

/** `changed` takes every file the host's watcher reports. */
export type Api = { changed(file: string): void; close(): void };

/**
 * Every `/__playground` API, for the dev server and the production server
 * alike, ending with a JSON 404 so an unknown route never answers with the app.
 * The host registers the request guard ahead of it.
 */
export function registerApi(options: ApiOptions): Api {
  const { root, env, middlewares, logger, events } = options;
  const workspaceRoot = resolve(root, "../..");
  const dir = resolve(root, ".playground");
  const pagesDir = resolve(root, "src/pages");
  const endpoint = fixedGavel(env.PLAYGROUND_GAVEL_URL);
  const captainURL = env.PLAYGROUND_CAPTAIN_URL ?? "http://localhost:9020";
  configureComments({ dir, endpoint, workspace: workspaceRoot });
  const runs = createAgentRuns({ dir, captainURL, cwd: workspaceRoot, skillPath: resolve(workspaceRoot, ".agents/skills/clicky-ui-playground/SKILL.md") });
  const prompts = createPromptRuns({ dir, endpoint, workspace: workspaceRoot });
  const app = { middlewares, logger, dir, pagesDir };

  // Vocabularies and agent runs come before comments: comment posts wait for the
  // first vocabulary load, and the comment routes answer every path they are not asked for.
  const vocabularies = options.vocabularies();
  registerAgentRunsMiddleware({ ...app, runs });
  registerPromptRunsMiddleware({ ...app, runs: prompts });
  const navigation = registerNavigationMiddleware({ ...app, endpoint, ...(options.metadataRoots ? { metadataRoots: options.metadataRoots } : {}) });
  registerCommentsMiddleware(app);
  registerRepositoryDocumentsMiddleware({ ...app, endpoint });
  registerBookmarkletMiddleware({ ...app, ...options.bookmarklet });
  registerSourcesMiddleware({ ...app, commentsDir: dir, workspaceRoot, events });
  registerVisualEditsMiddleware({ ...app, workspaceRoot, changed: events.changed });
  registerExportsMiddleware(app);
  registerBlameMiddleware({ ...app, cwd: workspaceRoot });
  registerConnectionsMiddleware({ ...app, gavel: endpoint, captainURL });
  registerRuntimeProfilesMiddleware({ ...app, whoamiURL: `${captainURL}/api/v1/whoami?models=true`, permissionsURL: `${captainURL}/api/captain/ai/permissions/catalog`, resolveURL: `${captainURL}/api/chat/runtime-profiles/resolve`, presetsResolveURL: `${captainURL}/api/chat/runtime-presets/resolve` });
  registerWorkspaceFilesMiddleware({ ...app, cwd: workspaceRoot });
  registerPageActivityMiddleware(app);
  const preview = registerSvgPreviewMiddleware({ middlewares, root, workspaceRoot });
  middlewares.use(PLAYGROUND_PREFIX, (request, response, next) => {
    const path = `${PLAYGROUND_PREFIX}${request.url === "/" ? "" : request.url}`;
    if (options.served.some((prefix) => path.startsWith(prefix))) return next();
    sendJson(response, 404, { error: `Unknown playground route ${request.method} ${path.split("?")[0]}` });
  });

  return {
    changed(file) {
      navigation.clearMeta();
      vocabularies.changed(file);
      preview.changed(file);
    },
    close: () => vocabularies.close(),
  };
}

/**
 * A file written through the API is new to the watcher, and the client navigates
 * to it at once. Announcing it makes `import.meta.glob` in the registry
 * re-evaluate deterministically instead of racing the watcher.
 */
function watcherEvents(server: ViteDevServer): SourceEvents {
  return {
    created: (file) => server.watcher.emit("add", file),
    changed: (file) => server.watcher.emit("change", file),
    deleted: (file) => server.watcher.emit("unlink", file),
    folderCreated: (folder) => server.watcher.emit("addDir", folder),
    folderDeleted: (folder) => server.watcher.emit("unlinkDir", folder),
  };
}

/** The dev server's request guard and API. Keep it ahead of anything else that serves requests. */
export function playgroundApi({ root, env, vocabularyRoots }: { root: string; env: Record<string, string>; vocabularyRoots: string[] }): Plugin[] {
  const vocabulary = vocabularySources({ roots: vocabularyRoots });
  const bookmarklet = bookmarkletBundle(root);
  const api: Plugin = {
    name: "playground-api",
    enforce: "pre",
    // A test run has no use for the API, and mounting it resumes recorded prompt runs.
    apply: (_config, { mode }) => mode !== "test",
    async configureServer(server) {
      server.middlewares.use(requestGuard({ allowLanWrites: lanWritesAllowed(env.PLAYGROUND_ALLOW_LAN_WRITES) }));
      await bookmarklet.serve(server);
      const registered = registerApi({
        middlewares: server.middlewares,
        logger: server.config.logger,
        root,
        env,
        events: watcherEvents(server),
        bookmarklet: { script: bookmarklet.script, bundleError: bookmarklet.bundleError },
        vocabularies: () => vocabulary.register(server, { dir: resolve(root, ".playground"), pagesDir: resolve(root, "src/pages") }),
        served: [VOCABULARY_SOURCE_ROUTE],
      });
      const onChange = (_event: string, file: string) => registered.changed(file);
      server.watcher.on("all", onChange);
      server.httpServer?.once("close", () => {
        server.watcher.off("all", onChange);
        registered.close();
      });
    },
    async generateBundle() {
      this.emitFile(await bookmarklet.asset());
    },
  };
  return [api, vocabulary.plugin];
}
