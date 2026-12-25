/** Files that changed on disk in a repository, as the workspace event stream reports them. */
export type WorkspaceFileEvent = { path: string; op: "created" | "changed" | "removed" | "rescan" };
export type WorkspaceFilesDetail = { repositoryId: string; events: WorkspaceFileEvent[] };

// `repo:<id>:<sidebar folder>:<directory>`; the parts escape `%` and `:`.
const REPOSITORY_KEY = /^repo:([^:]+):[^:]*:([^:]+)$/;
const parentOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".");

/** The loaded folders of a repository whose listing `events` may have changed. */
export function staleFolderKeys(keys: Iterable<string>, repositoryId: string, events: readonly WorkspaceFileEvent[]): string[] {
  return [...keys].filter((key) => {
    const match = REPOSITORY_KEY.exec(key);
    if (!match || match[1] !== repositoryId) return false;
    const directory = decodeURIComponent(match[2]!);
    return events.some(({ path, op }) => {
      if (op === "rescan") return true;
      // A new or deleted file can create or empty any folder above it; an edit only touches its own listing.
      if (op === "changed") return parentOf(path) === directory;
      return directory === "." || path.startsWith(`${directory}/`);
    });
  });
}
