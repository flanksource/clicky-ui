import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * An empty playground checkout under `.tmp`: `root` is the app directory and
 * `base` what to delete. It carries the package manifests `loadConfiguration`
 * reads for the browser library names, declaring no exports.
 */
export function playgroundRoot(prefix: string): { base: string; root: string } {
  mkdirSync(".tmp", { recursive: true });
  const base = realpathSync(mkdtempSync(resolve(".tmp", prefix)));
  const root = join(base, "apps/playground");
  for (const directory of [join(base, "packages/ui"), join(root, "node_modules/@flanksource/facet")]) {
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "package.json"), JSON.stringify({ exports: {} }));
  }
  return { base, root };
}
