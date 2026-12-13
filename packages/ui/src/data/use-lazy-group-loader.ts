import { useCallback, useEffect, useReducer, useRef } from "react";
import { useLatest } from "../hooks/use-latest";
import {
  appendLazyGroupPage,
  lazyGroupHasMore,
  lazyGroupLoadedCount,
  lazyGroupPathKey,
  type LazyGroupPage,
  type LazyGroupPath,
  type LazyGroupRequest,
} from "./DataTable.grouping";

export type LazyGroupLoadState<T, M> = {
  /** What is loaded for the group. Stays on screen through a refresh and after a failed one. */
  page: LazyGroupPage<T, M> | undefined;
  /** How many pages `page` was assembled from; the next page request is this index. */
  pages: number;
  /** "refreshing" re-fetches the first page over loaded data, "more" appends the next one. */
  status: "idle" | "loading" | "refreshing" | "more";
  error: Error | undefined;
  /** Which request `error` belongs to, so a retry repeats that one and not another. */
  failedDuring: "first" | "more" | undefined;
  /** The `refreshKey` the first page was last requested under. */
  refreshKey: string;
};

type LoaderOptions<T, M> = {
  loadGroup: (path: LazyGroupPath, request: LazyGroupRequest) => Promise<LazyGroupPage<T, M>>;
  pageSize: number;
  refreshKey: string;
};

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Owns the loaded children of every group a `LazyGroupTree` has opened, keyed by
 * path. The state outlives the nodes that render it, so collapsing a group and
 * opening it again costs no request; a changed `refreshKey` marks everything
 * stale and each group refetches its first page the next time it is mounted,
 * showing the old data until the new page lands.
 */
export function useLazyGroupLoader<T, M>(options: LoaderOptions<T, M>) {
  const latest = useLatest(options);
  const states = useRef<Record<string, LazyGroupLoadState<T, M>>>({});
  const controllers = useRef(new Map<string, AbortController>());
  const [, render] = useReducer((count: number) => count + 1, 0);

  const patch = useCallback((pathKey: string, update: (prev: LazyGroupLoadState<T, M> | undefined) => LazyGroupLoadState<T, M>) => {
    states.current = { ...states.current, [pathKey]: update(states.current[pathKey]) };
    render();
  }, []);

  const run = useCallback(
    async (path: LazyGroupPath, mode: "first" | "more") => {
      const pathKey = lazyGroupPathKey(path);
      const { loadGroup, pageSize, refreshKey } = latest.current;
      const before = states.current[pathKey];
      if (mode === "more" && !before?.page) throw new Error(`Cannot load more of ${pathKey} before its first page`);
      controllers.current.get(pathKey)?.abort();
      const controller = new AbortController();
      controllers.current.set(pathKey, controller);
      const pageIndex = mode === "more" ? before!.pages : 0;
      const cursor = mode === "more" ? before!.page!.nextCursor : undefined;
      patch(pathKey, (prev) => ({
        page: prev?.page,
        pages: mode === "more" ? prev!.pages : (prev?.pages ?? 0),
        status: mode === "more" ? "more" : prev?.page ? "refreshing" : "loading",
        error: undefined,
        failedDuring: undefined,
        refreshKey: mode === "more" ? prev!.refreshKey : refreshKey,
      }));
      try {
        const next = await loadGroup(path, { cursor, page: pageIndex, pageSize, signal: controller.signal });
        if (controller.signal.aborted) return;
        const merged = mode === "more" ? appendLazyGroupPage(before!.page!, next) : next;
        const added = lazyGroupLoadedCount(merged) - (mode === "more" ? lazyGroupLoadedCount(before!.page!) : 0);
        if (added === 0 && lazyGroupHasMore(merged)) {
          throw new Error(
            `loadGroup returned no children for ${pathKey} (page ${pageIndex}) but reports ${merged.total} in total`,
          );
        }
        patch(pathKey, (prev) => ({ ...prev!, page: merged, pages: pageIndex + 1, status: "idle", error: undefined, failedDuring: undefined }));
      } catch (error) {
        if (controller.signal.aborted) return;
        patch(pathKey, (prev) => ({ ...prev!, status: "idle", error: toError(error), failedDuring: mode }));
      } finally {
        if (controllers.current.get(pathKey) === controller) controllers.current.delete(pathKey);
      }
    },
    [latest, patch],
  );

  /** Loads a group's first page unless it is already loaded (or loading) under the current `refreshKey`. */
  const ensure = useCallback(
    (path: LazyGroupPath) => {
      const pathKey = lazyGroupPathKey(path);
      const state = states.current[pathKey];
      const current = state?.refreshKey === latest.current.refreshKey;
      const inFlight = controllers.current.has(pathKey);
      // A "loading" state without a request means the request was aborted by an
      // unmount; it has to be asked again rather than waited on.
      if (state && current && (state.status === "idle" || inFlight)) return;
      void run(path, "first");
    },
    [latest, run],
  );

  const loadMore = useCallback((path: LazyGroupPath) => void run(path, "more"), [run]);
  const retry = useCallback(
    (path: LazyGroupPath) => void run(path, states.current[lazyGroupPathKey(path)]?.failedDuring ?? "first"),
    [run],
  );

  useEffect(() => {
    const active = controllers.current;
    return () => {
      for (const controller of active.values()) controller.abort();
      active.clear();
    };
  }, []);

  return { states: states.current, ensure, loadMore, retry, refreshKey: options.refreshKey };
}
