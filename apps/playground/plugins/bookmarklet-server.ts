import { isAbsolute, resolve } from "node:path";
import { existsSync, watch, type FSWatcher } from "node:fs";
import { build, type InlineConfig, type Plugin, type ViteDevServer } from "vite";
import { registerBookmarkletMiddleware } from "./bookmarklet-middleware";
import { describeError } from "./http";
import { BOOKMARKLET_ROUTE } from "../src/routes";

/** The grabber host as one classic script defining `PlaygroundGrabber`. */
function grabberHostBuild(root: string) {
  return {
    configFile: false,
    root,
    logLevel: "warn",
    publicDir: false,
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      emptyOutDir: false,
      lib: {
        entry: resolve(root, "src/bookmarklet/host.ts"),
        name: "PlaygroundGrabber",
        formats: ["iife"],
      },
      rolldownOptions: { output: { codeSplitting: false } },
    },
  } satisfies InlineConfig;
}

/** The bundled grabber host, rebuilt for a dev server when a file it came from changes. */
export function bookmarkletBundle(root: string) {
  let script = "";
  let bundleError: string | undefined;
  let dependencies = new Set<string>();
  const bundle = async () => {
    const config = grabberHostBuild(root);
    await build({
      ...config,
      build: { ...config.build, write: false },
      plugins: [
        {
          name: "playground-bookmarklet-output",
          generateBundle(_output, files) {
            const entry = Object.values(files).find(
              (file) => file.type === "chunk" && file.isEntry,
            );
            if (!entry || entry.type !== "chunk")
              throw new Error("Bookmarklet entry was not emitted");
            script = entry.code;
            bundleError = undefined;
            dependencies = new Set([...this.getModuleIds()].map(path => path.split("?")[0]!));
          },
        },
      ],
    });
  };

  async function serve(server: ViteDevServer): Promise<void> {
    await bundle();
    let rebuild = Promise.resolve();
    const watchers = new Map<string, FSWatcher>();
    const observe = () => {
      for (const path of dependencies) {
        if (!isAbsolute(path) || !existsSync(path) || watchers.has(path)) continue;
        const watcher = watch(path, { persistent: false }, () => changed(path));
        watcher.on("error", cause => { script = ""; bundleError = cause.message; });
        watchers.set(path, watcher);
      }
    };
    const changed = (path: string) => {
      if (!dependencies.has(path)) return;
      rebuild = rebuild.then(bundle).then(observe).catch((cause: unknown) => {
        script = "";
        bundleError = describeError(cause);
      });
    };
    observe();
    server.httpServer?.once("close", () => { for (const watcher of watchers.values()) watcher.close(); });
  }

  return {
    serve,
    script: () => script,
    bundleError: () => bundleError,
    /** The script for a `vite build` output. */
    async asset() {
      await bundle();
      return { type: "asset" as const, fileName: BOOKMARKLET_ROUTE.slice(1), source: script };
    },
  };
}

export function playgroundBookmarklet(options: { root: string; dir: string }): Plugin {
  const bundle = bookmarkletBundle(options.root);
  return {
    name: "playground-bookmarklet",
    async configureServer(server) {
      await bundle.serve(server);
      registerBookmarkletMiddleware({ middlewares: server.middlewares, logger: server.config.logger, dir: options.dir, script: bundle.script, bundleError: bundle.bundleError });
    },
    async generateBundle() {
      this.emitFile(await bundle.asset());
    },
  };
}
