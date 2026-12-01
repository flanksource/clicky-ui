import type { BarrelIndex, Fragment } from "../schema.ts";
export type CommonJsSource = { hash: string; target: string };

/**
 * What a link build must precompute: the third-party runtime fragment, the entry map, build-time constants,
 * generated-file commands, converted CommonJS and the dependency manifest. The import graph of the
 * checkout's own source is deliberately absent; the service worker resolves it per request.
 * `barrels` indexes only the published (dist) and third-party barrels of the fragment; barrels in checkout source
 * are flattened by the worker from the live files.
 */
export type LinkBuild = {
  link: 2;
  library: string;
  version: string;
  fragment: Fragment;
  entries: Record<string, string>;
  barrels: BarrelIndex;
  defines: Record<string, string | boolean | number>;
  generated: Record<string, string>;
  pageSources?: Array<Omit<import("./page-sources.ts").PageSourceRoot, "link">>;
  commonjs?: Record<string, CommonJsSource>;
  /** The checkout's package.json facts the worker needs: dependencies, and `sideEffects` for barrel flattening. */
  package?: { dependencies?: Record<string, string>; peerDependencies?: Record<string, string>; sideEffects?: boolean | string[] };
};
export type LinkSource = { kind: "server"; url: string } | { kind: "folder"; session?: string };
export type LibraryLink = { id: string; build: LinkBuild; source: LinkSource };
export type StoredLink = LibraryLink & { directory?: FileSystemDirectoryHandle };
export type LinkCommand =
  | { type: "install"; link: StoredLink }
  | { type: "remove"; id: string }
  | { type: "files"; id: string }
  | { type: "invalidate"; id: string; paths: string[] };
export type LinkReply = { ok: true; files?: Record<string, string> };
export type LinkFrame = { id: string; links: readonly string[]; reload(): void | Promise<void> };
