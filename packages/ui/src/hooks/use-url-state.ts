import { useCallback, useMemo } from "react";
import { useRouter, type RouterAdapter } from "../rpc/router";
import type { SortState } from "./use-sort";

// URL-backed state built on the RouterAdapter, so a host's own router (not
// `window.location`) owns the URL. Reads come from `RouterAdapter.search`;
// writes go through `RouterAdapter.navigate` with the rest of the query string
// and the fragment preserved.

export type UrlStateSetOptions = {
  /** Overwrite the current history entry instead of pushing a new one. */
  replace?: boolean;
};

/** Two writes issued in the same tick — before the host re-renders with the
 *  first write's search string — must compose rather than the second clobbering
 *  the first, so the most recent write is remembered until the microtask that
 *  follows the current event handler. */
let pendingWrite: { from: string; to: string } | null = null;

function requireSearch(router: RouterAdapter, caller: string): string {
  if (router.search === undefined) {
    throw new Error(
      `${caller} needs RouterAdapter.search, but the active adapter does not provide it. Pass \`search\` (e.g. react-router's location.search) when building the adapter.`,
    );
  }
  return router.search;
}

function writeSearchParams(
  router: RouterAdapter,
  caller: string,
  mutate: (params: URLSearchParams) => void,
  { replace = false }: UrlStateSetOptions = {},
): void {
  const search = requireSearch(router, caller);
  const location = `${router.pathname}${search}`;
  const base = pendingWrite?.from === location ? pendingWrite.to : search;
  const params = new URLSearchParams(base);
  mutate(params);
  const query = params.toString();
  const nextSearch = query ? `?${query}` : "";
  pendingWrite = { from: location, to: nextSearch };
  queueMicrotask(() => {
    pendingWrite = null;
  });
  router.navigate(`${router.pathname}${nextSearch}${router.hash ?? ""}`, { replace });
}

export type UrlStateStringOptions = {
  /** Value used when the key is absent; setting it back removes the key so URLs stay clean. */
  defaultValue: string;
};

export type UrlStateCodecOptions<T> = {
  defaultValue: T;
  /** Decode the raw query value. Throw to reject it; the error is surfaced with the key and raw value. */
  parse(raw: string): T;
  serialize(value: T): string;
};

const identity = (value: string): string => value;

export type UrlStateSetter<T> = (next: T, options?: UrlStateSetOptions) => void;

/**
 * One query-string key as React state: `[value, setValue]`. The value is the
 * default while the key is absent. Pushes a history entry per write unless
 * `setValue(next, { replace: true })` — use replace for typing.
 */
export function useUrlState(key: string, options: UrlStateStringOptions): [string, UrlStateSetter<string>];
export function useUrlState<T>(key: string, options: UrlStateCodecOptions<T>): [T, UrlStateSetter<T>];
export function useUrlState<T>(
  key: string,
  options: UrlStateStringOptions | UrlStateCodecOptions<T>,
): [T | string, UrlStateSetter<T | string>] {
  const router = useRouter();
  const caller = `useUrlState("${key}")`;
  const codec: UrlStateCodecOptions<T | string> =
    "parse" in options ? options : { defaultValue: options.defaultValue, parse: identity, serialize: identity };
  const { serialize } = codec;
  const raw = new URLSearchParams(requireSearch(router, caller)).get(key);

  let value: T | string = codec.defaultValue;
  if (raw !== null) {
    try {
      value = codec.parse(raw);
    } catch (cause) {
      throw new Error(
        `${caller}: cannot parse "${raw}": ${cause instanceof Error ? cause.message : String(cause)}`,
        { cause },
      );
    }
  }

  const defaultSerialized = serialize(codec.defaultValue);
  const set = useCallback<UrlStateSetter<T | string>>(
    (next, setOptions) => {
      const serialized = serialize(next);
      writeSearchParams(
        router,
        caller,
        (params) => {
          if (serialized === defaultSerialized) params.delete(key);
          else params.set(key, serialized);
        },
        setOptions,
      );
    },
    [router, key, caller, serialize, defaultSerialized],
  );
  return [value, set];
}

export type UrlTableState = {
  search: string;
  sort: SortState | null;
  /** Zero-based, matching DataTable's `onPageChange`. The URL carries it one-based (`page=3` is `page: 2`). */
  page: number;
  pageSize: number;
  /** Selected values per filter key. Keys with no values are absent. */
  filters: Record<string, string[]>;
};

export type UseUrlTableStateOptions = {
  /** Namespaces every key (`runs.q`, `runs.sort`, …) so several tables can share one URL. */
  prefix?: string;
  /** Page size when the URL carries none, and the value whose URL key is omitted. Defaults to 25. */
  defaultPageSize?: number;
};

export type UseUrlTableStateResult = {
  state: UrlTableState;
  /** Replaces history (typing) and resets the page. */
  setSearch: (search: string, options?: UrlStateSetOptions) => void;
  /** Pass `null` to clear the sort. Resets the page. */
  setSort: (sort: SortState | null, options?: UrlStateSetOptions) => void;
  setPage: (page: number, options?: UrlStateSetOptions) => void;
  /** Resets the page. */
  setPageSize: (pageSize: number, options?: UrlStateSetOptions) => void;
  /** Sets one filter's values (empty clears it). Resets the page. */
  setFilter: (key: string, values: string[], options?: UrlStateSetOptions) => void;
  /** Applies several fields as a single navigation. The page resets unless `patch.page` is given. */
  update: (patch: Partial<UrlTableState>, options?: UrlStateSetOptions) => void;
};

const FILTER_SEGMENT = "f.";

function positiveInteger(raw: string, caller: string, name: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${caller}: "${name}" must be a positive integer, got "${raw}"`);
  }
  return value;
}

function parseSort(raw: string | null): SortState | null {
  if (!raw) return null;
  return raw.startsWith("-") ? { key: raw.slice(1), dir: "desc" } : { key: raw, dir: "asc" };
}

/**
 * Table list state — search, sort, page, page size and filters — kept in the
 * URL so it survives reloads and can be shared. Keys: `q`, `sort` (`-key` for
 * descending), `page` (one-based), `size`, and repeated `f.<filter>` values.
 */
export function useUrlTableState(options: UseUrlTableStateOptions = {}): UseUrlTableStateResult {
  const { prefix, defaultPageSize = 25 } = options;
  const router = useRouter();
  const caller = "useUrlTableState";
  const search = requireSearch(router, caller);
  const name = useCallback((segment: string) => (prefix ? `${prefix}.${segment}` : segment), [prefix]);

  const state = useMemo<UrlTableState>(() => {
    const params = new URLSearchParams(search);
    const filterPrefix = name(FILTER_SEGMENT);
    const filters: Record<string, string[]> = {};
    for (const key of new Set(params.keys())) {
      if (!key.startsWith(filterPrefix)) continue;
      const values = params.getAll(key);
      if (values.length > 0) filters[key.slice(filterPrefix.length)] = values;
    }
    const page = params.get(name("page"));
    const size = params.get(name("size"));
    return {
      search: params.get(name("q")) ?? "",
      sort: parseSort(params.get(name("sort"))),
      page: page === null ? 0 : positiveInteger(page, caller, name("page")) - 1,
      pageSize: size === null ? defaultPageSize : positiveInteger(size, caller, name("size")),
      filters,
    };
  }, [search, name, defaultPageSize]);

  const commit = useCallback(
    (mutate: (params: URLSearchParams) => void, resetPage: boolean, setOptions?: UrlStateSetOptions) =>
      writeSearchParams(
        router,
        caller,
        (params) => {
          mutate(params);
          if (resetPage) params.delete(name("page"));
        },
        setOptions,
      ),
    [router, name],
  );

  const applySearch = useCallback(
    (params: URLSearchParams, value: string) => {
      if (value) params.set(name("q"), value);
      else params.delete(name("q"));
    },
    [name],
  );
  const applySort = useCallback(
    (params: URLSearchParams, sort: SortState | null) => {
      if (sort === null) return void params.delete(name("sort"));
      if (!sort.key || sort.key.startsWith("-")) {
        throw new Error(`${caller}: sort key must be non-empty and must not start with "-", got "${sort.key}"`);
      }
      params.set(name("sort"), sort.dir === "desc" ? `-${sort.key}` : sort.key);
    },
    [name],
  );
  const applyPage = useCallback(
    (params: URLSearchParams, page: number) => {
      if (!Number.isInteger(page) || page < 0) {
        throw new Error(`${caller}: page is zero-based and must be a non-negative integer, got ${page}`);
      }
      if (page === 0) params.delete(name("page"));
      else params.set(name("page"), String(page + 1));
    },
    [name],
  );
  const applyPageSize = useCallback(
    (params: URLSearchParams, pageSize: number) => {
      if (!Number.isInteger(pageSize) || pageSize < 1) {
        throw new Error(`${caller}: pageSize must be a positive integer, got ${pageSize}`);
      }
      if (pageSize === defaultPageSize) params.delete(name("size"));
      else params.set(name("size"), String(pageSize));
    },
    [name, defaultPageSize],
  );
  const applyFilter = useCallback(
    (params: URLSearchParams, key: string, values: string[]) => {
      const param = `${name(FILTER_SEGMENT)}${key}`;
      params.delete(param);
      for (const value of values) params.append(param, value);
    },
    [name],
  );

  return useMemo<UseUrlTableStateResult>(
    () => ({
      state,
      setSearch: (value, setOptions) =>
        commit((params) => applySearch(params, value), true, { replace: true, ...setOptions }),
      setSort: (sort, setOptions) => commit((params) => applySort(params, sort), true, setOptions),
      setPage: (page, setOptions) => commit((params) => applyPage(params, page), false, setOptions),
      setPageSize: (pageSize, setOptions) =>
        commit((params) => applyPageSize(params, pageSize), true, setOptions),
      setFilter: (key, values, setOptions) =>
        commit((params) => applyFilter(params, key, values), true, setOptions),
      update: (patch, setOptions) =>
        commit(
          (params) => {
            if (patch.search !== undefined) applySearch(params, patch.search);
            if (patch.sort !== undefined) applySort(params, patch.sort);
            if (patch.pageSize !== undefined) applyPageSize(params, patch.pageSize);
            if (patch.filters !== undefined) {
              const filterPrefix = name(FILTER_SEGMENT);
              for (const key of new Set(params.keys())) if (key.startsWith(filterPrefix)) params.delete(key);
              for (const [key, values] of Object.entries(patch.filters)) applyFilter(params, key, values);
            }
            if (patch.page !== undefined) applyPage(params, patch.page);
          },
          patch.page === undefined,
          setOptions,
        ),
    }),
    [state, commit, name, applySearch, applySort, applyPage, applyPageSize, applyFilter],
  );
}
