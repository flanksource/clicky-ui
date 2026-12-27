import { useCallback, useEffect, useRef, useState } from "react";

type RemoteSearchState<T> = { scope: string | undefined; query: string; found: T; loading: boolean; error?: string };

/**
 * Resolves a Combobox's `onSearch` against an async search, latest query wins.
 * `query` is empty while nothing is searched for. A new `scope` drops earlier
 * matches and, being a new `onSearch`, makes an open Combobox search again.
 */
export function useRemoteSearch<T>({
  search,
  none,
  scope,
}: {
  search: ((query: string) => Promise<T>) | undefined;
  /** What a search that finds nothing returns. */
  none: T;
  scope?: string | undefined;
}) {
  const idle = { scope, query: "", found: none, loading: false };
  const [state, setState] = useState<RemoteSearchState<T>>(idle);
  const latestId = useRef(0);

  // Read through a ref: Combobox restarts its debounce when it is given a new
  // search function, so a host that re-renders often would never be searched.
  const latest = useRef({ search, none });
  useEffect(() => {
    latest.current = { search, none };
  }, [search, none]);

  const onSearch = useCallback(
    (query: string) => {
      const id = ++latestId.current;
      const { search, none } = latest.current;
      const finish = (found: T, error?: string) => {
        if (latestId.current !== id) return;
        setState({ scope, query, found, loading: false, ...(error !== undefined ? { error } : {}) });
      };
      if (!query || !search) {
        finish(none);
        return;
      }
      setState((current) => ({
        scope,
        query,
        found: current.scope === scope ? current.found : none,
        loading: true,
      }));
      search(query).then(
        (found) => finish(found),
        (error: unknown) => finish(none, error instanceof Error ? error.message : String(error)),
      );
    },
    [scope],
  );

  const { query, found, loading, error }: RemoteSearchState<T> = state.scope === scope ? state : idle;
  return { query, found, loading, error, onSearch: search ? onSearch : undefined };
}
