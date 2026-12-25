// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import type { DocumentRepository } from "../../src/documents/types";
import { fixedGavel } from "../gavel-launch-server";
import { documentSearch } from "./document-search";

afterEach(() => vi.unstubAllGlobals());

const repository: DocumentRepository = { id: "11111111-1111-1111-1111-111111111111", root: "/repo", name: "Notes", folders: [{ path: "docs", overrides: ["!drafts"] }] };
const file = (path: string) => ({ path, name: path.split("/").at(-1)!, directory: false, visible: true });
const input = { repository, folder: repository.folders[0]!, path: "docs" };

it("lists a folder once for concurrent searches, matching name or path, and lists again afterwards", async () => {
  const requests: { url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: URL, init: RequestInit) => {
    requests.push({ url: url.href, body: JSON.parse(String(init.body)) });
    return Response.json([file("docs/Setup.md"), file("docs/deep/notes.md")]);
  }));
  const search = documentSearch({ endpoint: fixedGavel("http://gavel.local") });

  const [byName, byPath] = await Promise.all([search({ ...input, needle: "setup" }), search({ ...input, needle: "deep/" })]);

  expect([byName, byPath]).toEqual([[file("docs/Setup.md")], [file("docs/deep/notes.md")]]);
  expect(requests).toEqual([{ url: "http://gavel.local/api/workspace/files", body: { root: "/repo", path: "docs", overrides: ["!drafts"], overrideDirectory: "docs" } }]);

  await search({ ...input, needle: "setup" });
  expect(requests).toHaveLength(2);
});

it("rejects a listing that is not an array and does not keep the failure", async () => {
  const fetch = vi.fn(async () => Response.json({ files: [] }));
  vi.stubGlobal("fetch", fetch);
  const search = documentSearch({ endpoint: fixedGavel("http://gavel.local") });
  await expect(search({ ...input, needle: "a" })).rejects.toThrow("invalid file listing for /repo/docs");
  await expect(search({ ...input, needle: "a" })).rejects.toThrow("invalid file listing");
  expect(fetch).toHaveBeenCalledTimes(2);
});
