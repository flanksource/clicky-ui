import { randomUUID } from "node:crypto";
import { isAbsolute, join, posix } from "node:path";
import {
  documentPath,
  folderPath,
  type DocumentRepository,
  type RepositoryFolder,
} from "../src/documents/types";
import { readJsonStore, writeJsonStore } from "./files";
import { badRequest, HttpError, validated } from "./http";

export class RepositoryDocuments {
  constructor(readonly directory: string) {}
  private get file(): string {
    return join(this.directory, "repositories.json");
  }
  all(): DocumentRepository[] {
    return readJsonStore(this.file, { empty: () => [], parse: (value) => this.parse(value) });
  }
  private parse(data: unknown): DocumentRepository[] {
    if (!Array.isArray(data)) throw new Error("Invalid repository catalog");
    const ids = new Set<string>();
    for (const repo of data) {
      if (
        !repo ||
        typeof repo !== "object" ||
        typeof repo.id !== "string" ||
        !/^[\da-f-]{36}$/.test(repo.id) ||
        ids.has(repo.id) ||
        typeof repo.root !== "string" ||
        !isAbsolute(repo.root) ||
        typeof repo.name !== "string" ||
        !Array.isArray(repo.folders)
      )
        throw new Error("Invalid repository catalog entry");
      for (const folder of repo.folders)
        if (!validFolder(folder as RepositoryFolder)) throw new Error("Invalid folder settings");
      ids.add(repo.id);
    }
    return data as DocumentRepository[];
  }
  add(input: { root: string; name: string }): DocumentRepository {
    if (!isAbsolute(input.root) || !input.name)
      throw badRequest("Repository root and name are required");
    const all = this.all();
    const existing = all.find((repo) => repo.root === input.root);
    if (existing) return existing;
    const repo = {
      ...input,
      id: randomUUID(),
      folders: [{ path: ".", overrides: [] }],
    };
    writeJsonStore(this.file, [...all, repo]);
    return repo;
  }
  folder(id: string, folder: RepositoryFolder): void {
    if (!validFolder(folder)) throw badRequest("Invalid folder settings");
    const all = this.all();
    const repo = all.find((entry) => entry.id === id);
    if (!repo) throw new HttpError("Repository not registered", 404);
    repo.folders = [
      ...repo.folders.filter((entry) => entry.path !== folder.path),
      folder,
    ];
    writeJsonStore(this.file, all);
  }
  document(id: string) {
    const { repositoryId, path } = validated(() => id.startsWith("folder:")
      ? folderPath(id)
      : documentPath(id));
    const repository = this.all().find((entry) => entry.id === repositoryId);
    if (!repository) throw new HttpError("Repository not registered", 404);
    return {
      repository,
      path,
      absolutePath: posix.join(repository.root, path),
    };
  }
}

function validFolder(folder: RepositoryFolder): boolean {
  return Boolean(folder) &&
    typeof folder.path === "string" &&
    (folder.path === "." ||
      (!folder.path.startsWith("/") &&
        !folder.path.split("/").some((part) => !part || [".", "..", ".git"].includes(part)))) &&
    !folder.path.includes("\\") &&
    Array.isArray(folder.overrides) &&
    folder.overrides.every(
      (rule) => typeof rule === "string" && !["\0", "\r", "\n"].some((character) => rule.includes(character)),
    );
}
