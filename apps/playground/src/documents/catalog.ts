import { useQuery } from "@tanstack/react-query";
import type { FolderPageEntry, MarkdownPageEntry } from "../registry";
import { queryClient, useQueryError } from "../query-client";
import { repositories, documentJson, workspaceURL } from "./api";
import { documentPath, folderPath, type DocumentRepository } from "./types";

const entries = new Map<string, MarkdownPageEntry>();
const NO_REPOSITORIES: DocumentRepository[] = [];
const repositoriesQuery = { queryKey: ["repositories"] as const, queryFn: repositories, refetchOnWindowFocus: false };

/** Re-reads the list, ignoring a read sent before whatever changed it. A failure is kept on the query. */
export async function refreshRepositories() {
  await queryClient.cancelQueries({ queryKey: repositoriesQuery.queryKey });
  await queryClient.prefetchQuery({ ...repositoriesQuery, staleTime: 0 });
}
export function repositoryById(id: string) {
  return queryClient.getQueryData<DocumentRepository[]>(repositoriesQuery.queryKey)?.find((repo) => repo.id === id);
}
export function repositoryFor(id: string) {
  return repositoryById(documentPath(id).repositoryId);
}
export function documentSourcePath(id: string): string {
  const parsed = documentPath(id);
  const repo = repositoryFor(id);
  if (!repo) throw new Error(`Repository ${parsed.repositoryId} is not loaded`);
  return `${repo.root}/${parsed.path}`;
}
export function repositoryPage(id: string): MarkdownPageEntry {
  const existing = entries.get(id);
  if (existing) return existing;
  const parsed = documentPath(id);
  const entry: MarkdownPageEntry = {
    kind: "markdown",
    slug: id,
    title: parsed.path.split("/").at(-1)!,
    group: "Repositories",
    file: parsed.path,
    loadGuidance: async () => ({ blocks: [] }),
    loadSource: async () => {
      const repo = repositoryFor(id);
      if (!repo) throw new Error("Repository not loaded");
      return (
        await documentJson<{ source: string }>(
          workspaceURL("file", repo.root, parsed.path),
        )
      ).source;
    },
  };
  entries.set(id, entry);
  return entry;
}
export function repositoryFolderPage(id: string): FolderPageEntry {
  const parsed = folderPath(id);
  return {
    kind: "folder",
    slug: id,
    path: parsed.path,
    title:
      parsed.path === "."
        ? (repositoryById(parsed.repositoryId)?.name ?? "Repository")
        : parsed.path.split("/").at(-1)!,
    group: "Repositories",
    loadGuidance: async () => ({ blocks: [] }),
  };
}
export function useRepositoryCatalog() {
  const query = useQuery(repositoriesQuery, queryClient);
  const error = useQueryError(query, "repositories");
  return {
    repositories: query.data ?? NO_REPOSITORIES,
    error,
    refresh: refreshRepositories,
  };
}
