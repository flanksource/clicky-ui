import type { CatalogNode } from "../connections/connectionBrowserModel";

export type CatalogPreview = Pick<CatalogNode, "query" | "profileQuery">;

/**
 * The query a sample runs for the one being authored. Sampling counts distinct
 * values as well as reading rows, so while a picked table's query is unedited
 * its bounded preview stands in for it; an edited query runs as written.
 */
export function sampledQuery(query: string, picked: CatalogPreview | undefined): string {
  return picked?.query && picked.profileQuery === query ? picked.query : query;
}
