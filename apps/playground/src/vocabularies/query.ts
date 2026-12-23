import { requestJson } from "../api";
import { VOCABULARIES_ROUTE } from "../routes";
import type { VocabularySnapshot } from "./types";

function validSnapshot(data: VocabularySnapshot): VocabularySnapshot {
  if (typeof data.revision !== "string" || !Array.isArray(data.items) || !Array.isArray(data.catalogs)) throw new Error("Invalid vocabulary catalog response");
  for (const catalog of data.catalogs) if (![catalog.alias, catalog.slug, catalog.file, catalog.page, catalog.instructions, catalog.previewRevision].every(value => typeof value === "string" && value.trim())) throw new Error("Invalid vocabulary page catalog response");
  return data;
}

export const vocabulariesQuery = {
  queryKey: ["vocabularies"] as const,
  queryFn: async ({ signal }: { signal: AbortSignal }) => validSnapshot(await requestJson<VocabularySnapshot>(VOCABULARIES_ROUTE, { signal })),
  // The revision names the content, so an unchanged one keeps the snapshot every consumer already has.
  structuralSharing: (previous: unknown, next: unknown) =>
    (previous as VocabularySnapshot | undefined)?.revision === (next as VocabularySnapshot).revision ? previous : next,
};
