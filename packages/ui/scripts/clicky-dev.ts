import { existsSync, readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { gitInfo } from "./git-info.mjs";

const NAME = "@flanksource/clicky-ui";

// Entries whose source is not at the src path matching their dist path.
const STYLES: Record<string, string> = {
  "./styles.css": "src/styles/full.css",
  "./theme.css": "src/styles/theme.css",
  "./mdx-editor.css": "src/styles/mdx-editor.css",
};

type Target = string | { import?: Target; default?: Target };
type Manifest = { exports: Record<string, Target>; peerDependencies: Record<string, string> };

function readManifest<T>(directory: string): T {
  return JSON.parse(readFileSync(resolve(directory, "package.json"), "utf8")) as T;
}

function distPath(target: Target | undefined): string | undefined {
  return target === undefined || typeof target === "string" ? target : distPath(target.import ?? target.default);
}

/** Exact aliases from public entries to source. Entries with their own build, such as react-grab, have none. */
function sourceAliases(checkout: string, exports: Manifest["exports"]) {
  return Object.entries(exports).flatMap(([key, target]) => {
    const file = STYLES[key] ?? distPath(target)?.replace(/^\.\/dist\//, "src/").replace(/\.js$/, ".ts");
    if (!file?.startsWith("src/") || !existsSync(resolve(checkout, file))) return [];
    const id = (NAME + key.slice(1)).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return [{ find: new RegExp(`^${id}(?=\\?|$)`), replacement: resolve(checkout, file) }];
  });
}

/**
 * Vite plugin that runs clicky-ui from a checkout's source, so that saving a component hot-reloads the
 * app. Import it from the checkout itself: it has no runtime dependencies, and Node can load it as is.
 * Its aliases take precedence over the app's own for the same entries.
 */
export function clickyDev(options: { checkout: string }): Plugin {
  if (!existsSync(resolve(options.checkout, "package.json"))) throw new Error(`No clicky-ui checkout at ${options.checkout}`);
  const checkout = realpathSync(options.checkout);
  const { exports, peerDependencies } = readManifest<Manifest>(checkout);
  return {
    name: "clicky-dev",
    enforce: "pre",
    config(user) {
      const app = readManifest<{ dependencies?: object; devDependencies?: object }>(resolve(user.root ?? process.cwd()));
      const installed = { ...app.dependencies, ...app.devDependencies };
      const { commit, tag, date, dirty } = gitInfo(checkout);
      return {
        define: {
          __CLICKY_COMMIT__: JSON.stringify(commit),
          __CLICKY_TAG__: JSON.stringify(tag),
          __CLICKY_DATE__: JSON.stringify(date),
          __CLICKY_DIRTY__: JSON.stringify(dirty),
        },
        resolve: {
          alias: sourceAliases(checkout, exports),
          // The checkout has its own React. Hooks and contexts need the app's copy.
          dedupe: Object.keys(peerDependencies).filter((peer) => peer in installed),
        },
        // Packages that use clicky-ui would otherwise be prebundled with the built copy.
        optimizeDeps: { exclude: [NAME] },
      };
    },
    configResolved(config) {
      // Added afterwards, because setting it in config would replace Vite's default workspace root.
      config.server.fs.allow.push(checkout);
    },
  };
}
