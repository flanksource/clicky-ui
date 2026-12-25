import { describe, expect, it } from "vitest";
import { staleFolderKeys, type WorkspaceFileEvent } from "./workspace-files";

const REPO = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const root = `repo:${REPO}:.:.`;
const docs = `repo:${REPO}:.:docs`;
const guides = `repo:${REPO}:docs:docs/guides`;
const odd = `repo:${REPO}:.:a%3Ab %2541`;
const loaded = [root, docs, guides, odd, `repo:${OTHER}:.:docs`, "page:docs", "external"];

describe("staleFolderKeys", () => {
  it.each<[string, WorkspaceFileEvent[], string[]]>([
    ["a changed file re-reads only the folder holding it", [{ path: "docs/a.md", op: "changed" }], [docs]],
    ["a changed file at the top re-reads the repository root", [{ path: "README.md", op: "changed" }], [root]],
    ["a changed file in a folder nobody opened re-reads nothing", [{ path: "src/a.md", op: "changed" }], []],
    ["a new file re-reads every loaded folder above it", [{ path: "docs/guides/new/a.md", op: "created" }], [root, docs, guides]],
    ["a removed file re-reads every loaded folder above it", [{ path: "docs/a.md", op: "removed" }], [root, docs]],
    ["a rescan re-reads every loaded folder of the repository", [{ path: "", op: "rescan" }], [root, docs, guides, odd]],
    ["an escaped folder path is matched decoded", [{ path: "a:b %41/x.md", op: "changed" }], [odd]],
  ])("%s", (_label, events, expected) => {
    expect(staleFolderKeys(loaded, REPO, events)).toEqual(expected);
  });
});
