import type { GavelEndpoint } from "../gavel-launch-server";
import { workspaceJson } from "../repository-folder";
import { containingFolder, directoryCacheKey, revealPaths, type NavigationTarget } from "../../src/documents/repository-navigation";
import type { DirectoryEntry, DocumentRepository, RepositoryFolder } from "../../src/documents/types";
import type { NavigationEntry } from "../../src/navigation/types";
import { directoryActivity, type ActivityIndex, type RepositoryActivity } from "./activity";
import { coalesce, type DocumentSearch } from "./document-search";
import { documentKey, NavigationRequestError, repositoryKey } from "./keys";
import { emptyActivity, matchesActivity, sortRanked, type Ranked, type ViewOptions } from "./tree";

const MARKDOWN = /\.(md|mdx|markdown)$/i;

export type DirectoryListing = (input: { repository: DocumentRepository; folder: RepositoryFolder; path: string; includeIgnored: boolean }) => Promise<DirectoryEntry[]>;

/**
 * Gavel `workspace/entries` for one directory, exactly as the client's
 * `directoryEntries` asks for it. Concurrent asks share one request.
 */
export function directoryLister({ endpoint }: { endpoint: GavelEndpoint }): DirectoryListing {
  const listing = coalesce<DirectoryEntry[]>();
  return ({ repository, folder, path, includeIgnored }) =>
    listing(`${directoryCacheKey({ repositoryId: repository.id, path, folder })}\0${includeIgnored}`, async () => {
      const value = await workspaceJson<DirectoryEntry[]>({
        endpoint,
        path: "entries",
        body: { root: repository.root, path, overrides: folder.overrides, overrideDirectory: folder.path, includeIgnored },
      });
      if (!Array.isArray(value)) throw new Error(`Gavel returned an invalid directory listing for ${repository.root}/${path}`);
      return value;
    });
}

export type RepositoryContext = {
  list: DirectoryListing;
  search: DocumentSearch;
  options: ViewOptions;
  activity: ActivityIndex;
  records: readonly RepositoryActivity[];
  /** The active document or folder when `options.active` is one; its ancestors come back open. */
  target: NavigationTarget | undefined;
};

const leafName = (path: string) => path.split("/").at(-1)!;
const directoryLabel = (repository: DocumentRepository, path: string) => (path === "." ? repository.name : leafName(path));

/** Directories above the active target that must come back open, outermost first. */
function revealChain(ctx: RepositoryContext, repository: DocumentRepository, folder: RepositoryFolder): Set<string> | undefined {
  const { target } = ctx;
  if (target?.repositoryId !== repository.id) return undefined;
  if (containingFolder(repository.folders, target.path)?.path !== folder.path) return undefined;
  const chain = revealPaths({ folder, target });
  return new Set(target.kind === "folder" ? chain.slice(0, -1) : chain);
}

const onActivePath = (ctx: RepositoryContext, path: string) =>
  ctx.target !== undefined && (ctx.target.path === path || ctx.target.path.startsWith(`${path}/`));

type EntryInput = { repository: DocumentRepository; folder: RepositoryFolder; path: string; hidden?: boolean; forced?: boolean };

/** A repository directory entry, or undefined when the filters leave nothing below it (unless `forced`). */
function directoryEntry(ctx: RepositoryContext, { repository, folder, path, hidden = false, forced = false }: EntryInput): Ranked | undefined {
  const { activity, matches } = directoryActivity({ records: ctx.records, repositoryId: repository.id, directory: path, filters: ctx.options.filters });
  if (ctx.options.filters.length && !matches && !forced) return undefined;
  const label = directoryLabel(repository, path);
  return {
    entry: {
      key: repositoryKey({ repositoryId: repository.id, folder: folder.path, path }),
      kind: "folder",
      label: hidden ? `${label} (ignored)` : label,
      slug: `folder:${repository.id}/${path}`,
      source: "repository",
      hasChildren: true,
      activity,
      repository: { id: repository.id, folder: folder.path, path },
      ...(hidden ? { hidden: true } : {}),
    },
    order: Number.POSITIVE_INFINITY,
    label,
  };
}

function documentEntry(ctx: RepositoryContext, repository: DocumentRepository, folder: RepositoryFolder, entry: DirectoryEntry): Ranked | undefined {
  const id = `document:${repository.id}/${entry.path}`;
  const activity = ctx.activity.get(id) ?? emptyActivity();
  if (!matchesActivity(activity, ctx.options.filters) && ctx.target?.path !== entry.path) return undefined;
  return {
    entry: {
      key: documentKey(id),
      kind: "document",
      label: entry.visible ? entry.name : `${entry.name} (ignored)`,
      slug: id,
      source: "repository",
      hasChildren: false,
      activity,
      repository: { id: repository.id, folder: folder.path, path: entry.path },
      ...(entry.visible ? {} : { hidden: true }),
    },
    order: Number.POSITIVE_INFINITY,
    label: entry.name,
  };
}

function open(item: Ranked, children: NavigationEntry[]): Ranked {
  return { ...item, entry: { ...item.entry, open: true, hasChildren: children.length > 0, children } };
}

/** One directory's children, with the directories on the active path opened and inlined. */
export async function listDirectory(ctx: RepositoryContext, repository: DocumentRepository, folder: RepositoryFolder, path: string): Promise<NavigationEntry[]> {
  const chain = revealChain(ctx, repository, folder) ?? new Set<string>();
  const entries = (await ctx.list({ repository, folder, path, includeIgnored: chain.has(path) })).filter(
    (entry) => entry.visible || onActivePath(ctx, entry.path),
  );
  const ranked: Ranked[] = [];
  for (const entry of entries) {
    if (!entry.directory) {
      const document = MARKDOWN.test(entry.path) && documentEntry(ctx, repository, folder, entry);
      if (document) ranked.push(document);
      continue;
    }
    const item = directoryEntry(ctx, { repository, folder, path: entry.path, hidden: !entry.visible, forced: onActivePath(ctx, entry.path) });
    if (!item) continue;
    ranked.push(chain.has(entry.path) ? open(item, await listDirectory(ctx, repository, folder, entry.path)) : item);
  }
  return sortRanked(ranked, ctx.options.sort);
}

/** One entry per repository and configured sidebar folder; the folder holding the active document comes back open. */
export async function repositoryRoots(ctx: RepositoryContext, repositories: readonly DocumentRepository[]): Promise<Ranked[]> {
  const roots: Ranked[] = [];
  for (const repository of repositories) {
    for (const folder of repository.folders) {
      const chain = revealChain(ctx, repository, folder);
      const item = directoryEntry(ctx, { repository, folder, path: folder.path, forced: Boolean(chain) });
      if (!item) continue;
      roots.push(chain?.has(folder.path) ? open(item, await listDirectory(ctx, repository, folder, folder.path)) : item);
    }
  }
  return roots;
}

/**
 * The tree of `files` under `start`: every directory on the way to one is open
 * with its children inlined. Undefined when the sidebar filters leave nothing.
 */
function matchedTree(ctx: RepositoryContext, repository: DocumentRepository, folder: RepositoryFolder, start: string, files: readonly DirectoryEntry[]): Ranked | undefined {
  const prefix = start === "." ? "" : `${start}/`;
  const directories = new Map<string, Set<string>>();
  const documents = new Map<string, DirectoryEntry[]>();
  for (const file of files) {
    if (!file.path.startsWith(prefix)) throw new Error(`Gavel listed ${file.path} outside ${repository.root}/${start}`);
    let parent = start;
    for (const part of file.path.slice(prefix.length).split("/").slice(0, -1)) {
      const child = parent === "." ? part : `${parent}/${part}`;
      directories.set(parent, (directories.get(parent) ?? new Set()).add(child));
      parent = child;
    }
    documents.set(parent, [...(documents.get(parent) ?? []), file]);
  }
  const build = (path: string): Ranked | undefined => {
    const ranked = [
      ...[...(directories.get(path) ?? [])].map(build),
      ...(documents.get(path) ?? []).map((file) => documentEntry(ctx, repository, folder, file)),
    ].filter((item) => item !== undefined);
    const item = ranked.length ? directoryEntry(ctx, { repository, folder, path }) : undefined;
    return item && open(item, sortRanked(ranked, ctx.options.sort));
  };
  return build(start);
}

const nameMatches = (repository: DocumentRepository, needle: string) => repository.name.toLowerCase().includes(needle);

/**
 * Search across every repository's configured folders. A repository whose name
 * matches shows its folders closed (their contents load on expand); otherwise
 * only folders holding matching documents come back.
 */
export async function matchingRepositories(ctx: RepositoryContext, repositories: readonly DocumentRepository[]): Promise<Ranked[]> {
  const needle = ctx.options.query.trim().toLowerCase();
  const found = await Promise.all(
    repositories.flatMap((repository) =>
      repository.folders.map((folder) =>
        nameMatches(repository, needle)
          ? directoryEntry(ctx, { repository, folder, path: folder.path })
          : ctx.search({ repository, folder, path: folder.path, needle }).then((files) => matchedTree(ctx, repository, folder, folder.path, files)),
      ),
    ),
  );
  return found.filter((item) => item !== undefined);
}

/** Children of a repository directory node: its listing, or, while searching, only the matching subtree. */
export async function repositoryChildren(
  ctx: RepositoryContext,
  repositories: readonly DocumentRepository[],
  node: { repositoryId: string; folder: string; path: string },
): Promise<NavigationEntry[]> {
  const repository = repositories.find((candidate) => candidate.id === node.repositoryId);
  if (!repository) throw new NavigationRequestError(`Unknown repository ${node.repositoryId}`);
  const folder = repository.folders.find((candidate) => candidate.path === node.folder);
  if (!folder) throw new NavigationRequestError(`Repository ${repository.name} has no sidebar folder ${node.folder}`);
  const needle = ctx.options.query.trim().toLowerCase();
  if (!needle || nameMatches(repository, needle)) return listDirectory(ctx, repository, folder, node.path);
  const files = await ctx.search({ repository, folder, path: node.path, needle });
  return matchedTree(ctx, repository, folder, node.path, files)?.entry.children ?? [];
}
