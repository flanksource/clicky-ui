import type { DirectoryEntry, DocumentRepository, RepositoryFolder } from "../../src/documents/types";
import type { GavelEndpoint } from "../gavel-launch-server";
import { workspaceJson } from "../repository-folder";

/** The documents under `path` of one sidebar folder that match the lower-case `needle`. */
export type DocumentSearch = (input: { repository: DocumentRepository; folder: RepositoryFolder; path: string; needle: string }) => Promise<DirectoryEntry[]>;

/** One request per key while it is in flight; nothing is kept once it settles. */
export function coalesce<T>(): (key: string, load: () => Promise<T>) => Promise<T> {
  const pending = new Map<string, Promise<T>>();
  return (key, load) => {
    let request = pending.get(key);
    if (!request) {
      request = load().finally(() => pending.delete(key));
      pending.set(key, request);
    }
    return request;
  };
}

/** Matches names and paths against Gavel's listing of every visible Markdown file in the folder. */
export function documentSearch({ endpoint }: { endpoint: GavelEndpoint }): DocumentSearch {
  const listing = coalesce<DirectoryEntry[]>();
  return async ({ repository, folder, path, needle }) => {
    const body = { root: repository.root, path, overrides: folder.overrides, overrideDirectory: folder.path };
    const files = await listing(JSON.stringify(body), async () => {
      const value = await workspaceJson<DirectoryEntry[]>({ endpoint, path: "files", body });
      if (!Array.isArray(value)) throw new Error(`Gavel returned an invalid file listing for ${repository.root}/${path}`);
      return value;
    });
    return files.filter((file) => [file.name, file.path].some((value) => value.toLowerCase().includes(needle)));
  };
}
