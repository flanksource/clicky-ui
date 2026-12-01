import type { StoredLink } from "../link/types.ts";
import { linkFileExists, readLinkFile } from "../link/source.ts";
import { PROBE_CONCURRENCY, createLimiter } from "./link-source.ts";

/**
 * Reads checkout files for the worker's own questions (does this import resolve, what does this barrel
 * re-export), separately from the reads that serve a module. At most `PROBE_CONCURRENCY` are in flight, which
 * keeps a barrel with thousands of imports inside the browser's connection budget.
 */
export function createCheckoutAccess(options: { fetch?: typeof fetch; readFolder(settings: { link: StoredLink; path: string }): Promise<Uint8Array> }) {
  const limit = createLimiter(PROBE_CONCURRENCY);
  // Files known to exist; absence is never cached, so a file added later is found by the next resolution.
  const present = new Map<string, Set<string>>();
  const read = (link: StoredLink, path: string): Promise<Uint8Array> => limit(() => link.source.kind === "folder" ? options.readFolder({ link, path }) : readLinkFile({ link, path, fetch: options.fetch ?? fetch }));
  return {
    read,
    async exists(link: StoredLink, path: string): Promise<boolean> {
      if (present.get(link.id)?.has(path)) return true;
      const found = await linkFileExists(() => read(link, path));
      if (found) { const files = present.get(link.id) ?? new Set<string>(); files.add(path); present.set(link.id, files); }
      return found;
    },
    forget(id: string, paths?: string[]): void {
      if (paths) for (const path of paths) present.get(id)?.delete(path); else present.delete(id);
    },
  };
}
