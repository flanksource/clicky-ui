import { useMemo } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { searchParams, type SearchResult, type SearchValues } from "./api";

// The first batch survives a trip to detail in the query cache. A refresh
// replaces it and starts the new snapshot at the top.
const positions = new WeakMap<SearchResult, { current: number }>();

export function useTraceSearch(options: {
  queryKey: readonly unknown[];
  baseUrl: string;
  value: SearchValues;
  enabled: boolean;
  read: (url: string, signal: AbortSignal) => Promise<SearchResult>;
}) {
  const { queryKey, baseUrl, value, enabled, read } = options;
  const client = useQueryClient();
  const query = useInfiniteQuery({
    queryKey,
    enabled,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    initialPageParam: "",
    queryFn: async ({ pageParam, signal }) => {
      const params = pageParam ? new URLSearchParams({ continuationToken: pageParam }) : searchParams(value);
      if (value.source) params.set("source", value.source);
      const result = await read(`${baseUrl}?${params}`, signal);
      if (pageParam && pageParam === result.nextToken) throw new Error("Trace search returned the same continuation twice.");
      return result;
    },
    getNextPageParam: (last: SearchResult) => last.nextToken,
  });
  const first = query.data?.pages[0];
  const scroll = useMemo(() => {
    const position = first && positions.get(first);
    if (position) return position;
    const initial = { current: 0 };
    if (first) positions.set(first, initial);
    return initial;
  }, [first]);
  const data = useMemo(() => {
    const pages = query.data?.pages;
    const last = pages?.at(-1);
    if (!last || !pages) return undefined;
    const seen = new Set<string>();
    const traces = pages.flatMap(page => page.traces).filter(trace => {
      if (seen.has(trace.traceId)) return false;
      seen.add(trace.traceId);
      return true;
    });
    return { ...last, traces };
  }, [query.data]);
  const refresh = () => {
    scroll.current = 0;
    void client.resetQueries({ queryKey, exact: true });
  };
  return {
    data, refresh, scroll,
    isFetching: query.isFetching && !query.isFetchingNextPage,
    error: query.isFetchNextPageError ? null : query.error,
    continuation: {
      loading: query.isFetchingNextPage,
      onLoadMore: () => {
        if (enabled && query.hasNextPage && !query.isFetching) void query.fetchNextPage({ cancelRefetch: false });
      },
      ...(query.isFetchNextPageError ? { error: query.error.message } : {}),
    },
  };
}
