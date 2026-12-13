import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useCacheChanges, useChangeSnapshotRetry } from "./use-cache-changes";
import { debugCaptureHeaders } from "../data/debugConsoleSignal";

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
  /** Set false when a host already subscribes to the resource's changes. */
  follow?: boolean;
}

export interface CacheResourcePage<T> {
  rows: T[];
  /** Every row the filters match, from Content-Range with Prefer: count=exact. */
  total: number;
  /** The change feed's cursor read before the rows; null when the resource has no feed. */
  cursor: string | null;
}

/** Coalesces a burst of changes into one refetch. */
const invalidateDelayMs = 100;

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

class CacheResourceRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function fetchCacheResource<T>({ base, resource, params = {}, signal }: CacheResourceRequest): Promise<CacheResourcePage<T>> {
  const query = cacheQueryString(params);
  const url = `${base}/${encodeURIComponent(resource)}${query ? `?${query}` : ""}`;
  const response = await fetch(url, { headers: { Accept: "application/json", Prefer: "count=exact", ...debugCaptureHeaders() }, ...(signal ? { signal } : {}) });
  if (!response.ok) {
    throw new CacheResourceRequestError(`${resource}: ${response.status} ${(await response.text()).trim() || response.statusText}`, response.status);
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
export function useCacheResource<T>({ base, resource, params = {}, enabled = true, all = false, follow = true }: CacheResourceOptions): UseQueryResult<CacheResourcePage<T>> {
  const result = useQuery({
    queryKey: cacheResourceKey(base, resource, params, all),
    queryFn: ({ signal }) => (all ? fetchAllCacheResource<T> : fetchCacheResource<T>)({ base, resource, params, signal }),
    enabled,
    staleTime: Infinity,
  });
  useCacheResourceChanges(base, resource, enabled && follow, result);
  return result;
}

function useCacheResourceChanges(base: string, resource: string, enabled: boolean, query: UseQueryResult<CacheResourcePage<unknown>>) {
  const client = useQueryClient();
  const url = `${base}/${encodeURIComponent(resource)}/changes`;
  const [from, setFrom] = useState<{ url: string; cursor: string } | null>(null);
  const [reset, setReset] = useState<{ url: string; version: number } | null>(null);
  const page = enabled ? query.data : undefined;
  const version = query.dataUpdatedAt;
  useChangeSnapshotRetry(enabled && reset?.url === url && from?.url !== url, query);
  const refetch = useMemo(() => coalesced(() => {
    void client.invalidateQueries({ queryKey: cacheResourceKey(base, resource) });
  }, invalidateDelayMs), [client, base, resource]);
  const cursor = page !== undefined && from?.url === url ? from.cursor : null;

  // Pin the first snapshot's cursor across refetches until the feed resets.
  if (from?.url !== url && typeof page?.cursor === "string" && (reset?.url !== url || reset.version !== version)) {
    setFrom({ url, cursor: page.cursor });
  }

  useEffect(() => refetch.cancel, [refetch]);
  useCacheChanges({
    url,
    cursor,
    onChange: refetch.call,
    onReset: ({ reason }) => {
      refetch.cancel();
      setReset({ url, version });
      setFrom(null);
      const queryKey = cacheResourceKey(base, resource);
      if (reason === "permissions" || reason === "visibility") {
        void client.cancelQueries({ queryKey }, { revert: false });
        client.setQueriesData<CacheResourcePage<unknown>>({ queryKey }, { rows: [], total: 0, cursor: null });
      }
      void client.invalidateQueries({ queryKey });
    },
  });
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
