import type { ChatContextItem } from "../data/ai/context";
import { fetchCacheResource, type CacheResourceParams } from "../hooks/use-cache-resource";
import { entityContextItemID } from "./OperationEntityContextPicker.model";
import type { ClickySurface } from "./types";

/**
 * A clicky cache registry resource that answers an entity surface's palette
 * search: rows are filtered server-side with PostgREST `ilike`, so a search
 * reaches every cached row rather than the list operation's first page, and a
 * picked row attaches as is, without a detail call.
 */
export type EntityContextCacheResource<Row = unknown> = {
  /** Where the registry is mounted, e.g. "/api/cache-data". */
  base: string;
  resource: string;
  /** Text fields the query matches, case-insensitively, anywhere in the value. */
  searchFields: readonly string[];
  /** Number fields the query matches exactly when it is a whole number. */
  numberFields?: readonly string[];
  /** Filters every search carries. */
  params?: CacheResourceParams;
  order?: string;
  /** Offers a last row that searches again with these params instead: a wider, slower read. */
  widen?: { label: string; params: CacheResourceParams };
  /** False when the surface's table cannot be browsed; its "Browse table…" row is left out. */
  browse?: boolean;
  /** The record id the surface's entity addresses the row by. */
  id(row: Row): string;
  item(row: Row): Pick<ChatContextItem, "label" | "fields">;
};

/** Escapes the LIKE metacharacters of literal text. */
function likeLiteral(text: string) {
  return text.replace(/[\\*%_]/g, (char) => `\\${char}`);
}

/**
 * The registry query a palette search runs: the resource's own filters, plus an
 * `or` of every search field containing the query. Operands are quoted, so a
 * query holding a comma, parenthesis or quote stays one value.
 */
export function cacheContextQuery(
  resource: Pick<EntityContextCacheResource, "searchFields" | "numberFields" | "params" | "order">,
  query: string,
  limit: number,
): CacheResourceParams {
  const text = query.trim();
  const terms = text
    ? [
        ...resource.searchFields.map((field) => `${field}.ilike.${JSON.stringify(`*${likeLiteral(text)}*`)}`),
        ...(/^\d+$/.test(text) ? (resource.numberFields ?? []).map((field) => `${field}.eq.${text}`) : []),
      ]
    : [];
  const params: CacheResourceParams = { ...resource.params };
  if (terms.length) {
    const own = params.or;
    const search = `(${terms.join(",")})`;
    params.or = own === undefined ? search : [...(typeof own === "string" ? [own] : own), search];
  }
  if (resource.order) params.order = resource.order;
  params.limit = String(limit);
  return params;
}

/** A cached row as a context item, shaped like a hydrated entity row's. */
export function cacheContextItem<Row>(
  surface: ClickySurface,
  resource: EntityContextCacheResource<Row>,
  row: Row,
): ChatContextItem {
  const id = resource.id(row);
  if (!id) throw new Error(`A ${resource.resource} row has no ${surface.key} id`);
  const { label, fields } = resource.item(row);
  return {
    id: entityContextItemID(surface.key, id),
    type: surface.key,
    label,
    ...(fields && Object.keys(fields).length ? { fields } : {}),
    payload: { surfaceKey: surface.key, surfaceTitle: surface.title, entity: surface.entity, id, record: row },
  };
}

export async function fetchCacheContextItems<Row>({
  surface,
  resource,
  query,
  limit,
  widened,
  signal,
}: {
  surface: ClickySurface;
  resource: EntityContextCacheResource<Row>;
  query: string;
  limit: number;
  widened: boolean;
  signal?: AbortSignal;
}): Promise<ChatContextItem[]> {
  const scoped = widened && resource.widen ? { ...resource, params: resource.widen.params } : resource;
  const page = await fetchCacheResource<Row>({
    base: resource.base,
    resource: resource.resource,
    params: cacheContextQuery(scoped, query, limit),
    ...(signal ? { signal } : {}),
  });
  return page.rows.map((row) => cacheContextItem(surface, resource, row));
}
