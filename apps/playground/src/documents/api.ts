import type {
  DirectoryEntry,
  DocumentRepository,
  RepositoryFolder,
} from "./types";
import { jsonBody, requestJson } from "../api";
import { DOCUMENTS_ROUTE, GAVEL_ROUTE } from "../routes";

export const documentJson = <T>(path: string, init?: RequestInit): Promise<T> =>
  requestJson<T>(path, init, {
    subject: "Repository request",
    nonJson: () => "Repository review requires a live playground server and Gavel workspace API",
  });
export const workspaceURL = (operation: string, root: string, path: string) =>
  `${GAVEL_ROUTE}/api/workspace/${operation}?${new URLSearchParams({ root, path })}`;
export const repositories = () =>
  documentJson<DocumentRepository[]>(`${DOCUMENTS_ROUTE}/repositories`);
export const addRepository = (path: string) =>
  documentJson<DocumentRepository>(
    `${DOCUMENTS_ROUTE}/repositories`,
    jsonBody("POST", { path }),
  );
export const saveFolder = (id: string, folder: RepositoryFolder) =>
  documentJson<DocumentRepository[]>(
    `${DOCUMENTS_ROUTE}/folder`,
    jsonBody("PUT", { id, folder }),
  );
export const directoryEntries = (input: {
  root: string;
  path: string;
  overrides: string[];
  includeIgnored?: boolean;
  overrideDirectory?: string;
}) =>
  documentJson<DirectoryEntry[]>(
    `${GAVEL_ROUTE}/api/workspace/entries`,
    jsonBody("POST", input),
  );
