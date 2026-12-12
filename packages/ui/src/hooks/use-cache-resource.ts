import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useEventSourceFactory, type EventSourceLike } from "./event-source";
import { useLatest } from "./use-latest";

/** PostgREST parameters of a clicky cache registry query; a list repeats its key. */
export type CacheResourceParams = Record<string, string | readonly string[] | undefined>;

export interface CacheResourceOptions {
  /** Where the registry is mounted, e.g. "/api/cache-data". */
  base: string;
  resource: string;
  params?: CacheResourceParams;
  enabled?: boolean;
  /** Read every matching row, a page of `limit` (default the registry's 1000) at a time. */
  all?: boolean;
}

export interface CacheResourcePage<T> {
  rows: T[];
  /** Every row the filters match, from Content-Range with Prefer: count=exact. */
  total: number;
  /** The change feed's cursor read before the rows; null when the resource has no feed. */
  cursor: string | null;
}

/** The change kinds a clicky cache feed sends; any of them may change the rows. */
const changeKinds = ["added", "updated", "removed", "dropped"] as const;

/** Coalesces a burst of changes into one refetch. */
const invalidateDelayMs = 100;

const EVENT_SOURCE_CLOSED = 2;

export function cacheResourceKey(base: string, resource: string, params?: CacheResourceParams, all?: boolean) {
  return params === undefined
    ? ["cache-resource", base, resource]
    : ["cache-resource", base, resource, cacheQueryString(params), all ? "all" : "page"];
}

/** The registry's largest page. */
const maxPage = 1000;

/**
 * Every row matching params, read page by page. The cursor is the first page's:
 * a change made while later pages are read is after it, so a feed opened from
 * it still reports that change.
 */
export async function fetchAllCacheResource<T>({ params = {}, ...request }: CacheResourceRequest): Promise<CacheResourcePage<T>> {
  const limit = Number(params.limit ?? maxPage);
  const first = await fetchCacheResource<T>({ ...request, params: { ...params, limit: String(limit), offset: "0" } });
  const rows = [...first.rows];
  while (rows.length < first.total) {
    const next = await fetchCacheResource<T>({ ...request, params: { ...params, limit: String(limit), offset: String(rows.length) } });
    if (next.rows.length === 0) break;
    rows.push(...next.rows);
  }
  return { rows, total: first.total, cursor: first.cursor };
}

export function cacheQueryString(params: CacheResourceParams): string {
  const search = new URLSearchParams();
  for (const key of Object.keys(params).sort()) {
    const value = params[key];
    if (value === undefined) continue;
    for (const item of typeof value === "string" ? [value] : value) search.append(key, item);
  }
  return search.toString();
}

export interface CacheResourceRequest {
  base: string;
  resource: string;
  params?: CacheResourceParams;
  /** Aborts the read, such as react-query's when its last observer unmounts. */
  signal?: AbortSignal;
}

export async function fetchCacheResource<T>({ base, resource, params = {}, signal }: CacheResourceRequest): Promise<CacheResourcePage<T>> {
  const query = cacheQueryString(params);
  const url = `${base}/${encodeURIComponent(resource)}${query ? `?${query}` : ""}`;
  const response = await fetch(url, { headers: { Accept: "application/json", Prefer: "count=exact" }, ...(signal ? { signal } : {}) });
  if (!response.ok) {
    throw new Error(`${resource}: ${response.status} ${(await response.text()).trim() || response.statusText}`);
  }
  const rows = (await response.json()) as T[];
  const range = response.headers.get("Content-Range");
  const total = Number(range?.split("/")[1]);
  if (!Number.isInteger(total)) {
    throw new Error(`${resource}: the response has no exact count in Content-Range ${JSON.stringify(range)}`);
  }
  return { rows, total, cursor: response.headers.get("X-Change-Cursor") };
}

/**
 * Rows of a clicky cache registry resource, kept current by its change feed:
 * every change to the resource refetches its queries. The feed is opened once,
 * from the cursor of the first rows, and stays open across refetches; a reset
 * or a closed feed refetches and subscribes again from the new rows' cursor.
 */
export function useCacheResource<T>({ base, resource, params = {}, enabled = true, all = false }: CacheResourceOptions): UseQueryResult<CacheResourcePage<T>> {
  const result = useQuery({
    queryKey: cacheResourceKey(base, resource, params, all),
    queryFn: ({ signal }) => (all ? fetchAllCacheResource<T> : fetchCacheResource<T>)({ base, resource, params, signal }),
    enabled,
    staleTime: Infinity,
  });
  useCacheResourceChanges(base, resource, enabled ? result.data : undefined);
  return result;
}

function useCacheResourceChanges(base: string, resource: string, page: CacheResourcePage<unknown> | undefined) {
  const factory = useEventSourceFactory();
  const client = useQueryClient();
  const [from, setFrom] = useState<{ cursor: string } | null>(null);
  // After a reset or a closed feed, only rows fetched later carry a cursor to resume from.
  const [ended, setEnded] = useState<CacheResourcePage<unknown> | undefined>(undefined);
  const current = useLatest(page);

  useEffect(() => {
    if (from === null && page !== undefined && page !== ended && typeof page.cursor === "string") setFrom({ cursor: page.cursor });
  }, [page, ended, from]);

  useEffect(() => {
    if (from === null) return;
    const invalidate = () => client.invalidateQueries({ queryKey: cacheResourceKey(base, resource) });
    const refetch = coalesced(() => void invalidate(), invalidateDelayMs);
    // Unsubscribing clears the pending refetch, so a resubscription refetches now.
    const resubscribe = () => {
      setEnded(current.current);
      setFrom(null);
      void invalidate();
    };
    const url = `${base}/${encodeURIComponent(resource)}/changes${from.cursor ? `?after=${encodeURIComponent(from.cursor)}` : ""}`;
    const source = factory(url);
    const unlisten = listen(source, [
      ...changeKinds.map((kind): Listener => [kind, refetch.call]),
      ["reset", resubscribe],
      [
        "error",
        () => {
          if (source.readyState === EVENT_SOURCE_CLOSED) resubscribe();
        },
      ],
    ]);
    return () => {
      unlisten();
      refetch.cancel();
      source.close();
    };
  }, [factory, client, base, resource, from, current]);
}

type Listener = [type: string, listener: () => void];

/**
 * Adds each listener to source and returns the function that removes them all.
 * A host's factory may hand back a shared connection, so closing it is not
 * enough to drop what one subscriber added.
 */
function listen(source: EventSourceLike, listeners: Listener[]): () => void {
  for (const [type, listener] of listeners) source.addEventListener(type, listener);
  return () => {
    for (const [type, listener] of listeners) source.removeEventListener(type, listener);
  };
}

/** Calls fn once delayMs after the last call; cancel drops a pending call. */
function coalesced(fn: () => void, delayMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    call: () => {
      clearTimeout(timer);
      timer = setTimeout(fn, delayMs);
    },
    cancel: () => clearTimeout(timer),
  };
}
