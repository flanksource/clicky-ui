import { useCallback, useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import type { ClickyRow } from "../data/Clicky";
import type { StaticIconComponent } from "../data/Icon";
import type { ChatContextItem } from "../data/ai/context";
import { CommandPalette } from "../overlay/CommandPalette";
import { useDebouncedRecord } from "./formMetadata";
import {
  ALL_CONTEXT_SCOPE,
  contextPaletteGroups,
  cycleContextScope,
  entityContextItemID,
  parseContextScope,
  type ContextPaletteSelection,
  type ContextPaletteSource,
  type EntityContextExtraSource,
} from "./OperationEntityContextPicker.model";
import {
  errorText,
  fetchSurfaceRows,
  searchParameter,
} from "./OperationEntityContextPalette.data";
import {
  OperationEntityContextPaletteInput,
  type ContextScopeChip,
} from "./OperationEntityContextPaletteInput";
import {
  fetchCacheContextItems,
  type EntityContextCacheResource,
} from "./OperationEntityContextCache";
import { getClickyRowId } from "./rowNavigation";
import type { ClickySurface, ResolvedOperation } from "./types";
import type { OperationsApiClient } from "./useOperations";

const SEARCH_DEBOUNCE_MS = 200;
const ALL_SCOPE_GROUP_LIMIT = 8;
const SCOPED_CACHE_LIMIT = 50;
const QUERY_KEY = "entity-context-palette";
const NO_CACHE_RESOURCES: Record<string, EntityContextCacheResource> = {};
const NOTHING_WIDENED: ReadonlySet<string> = new Set();

export type ContextPaletteSurface = {
  surface: ClickySurface;
  listOperation: ResolvedOperation;
  detailOperation?: ResolvedOperation;
  label: string;
  icon: string | StaticIconComponent;
  color?: string;
  group?: string;
};

export type OperationEntityContextPaletteProps = {
  client: OperationsApiClient;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  surfaces: ContextPaletteSurface[];
  extraSources: EntityContextExtraSource[];
  /** Surfaces searched through a cache resource instead of their list operation, by surface key. */
  cacheResources?: Record<string, EntityContextCacheResource>;
  attachedIds: ReadonlySet<string>;
  /** Hydrates a surface row and adds it; rejects when the row cannot be attached. */
  attachSurfaceRow: (entry: ContextPaletteSurface, row: ClickyRow) => Promise<void>;
  attachItem: (item: ChatContextItem) => void;
  /** Opens the full table (or the host's replacement) for a surface. */
  onBrowse: (surfaceKey: string) => void;
};

type SourceResult = { rows: ClickyRow[]; items: ChatContextItem[]; error?: string; fetching: boolean };

/**
 * The "Add context" search palette: a CommandPalette whose custom input is a row
 * of scope chips over a search field, with one result group per in-scope source.
 * A surface with a cache resource is searched there and its items attach as
 * fetched. Other surface rows come from the surface's list operation
 * (server-searched when it declares a search parameter, otherwise fetched once
 * per open and matched here); extra sources are host-supplied loaders.
 */
export function OperationEntityContextPalette({
  client,
  open,
  onOpenChange,
  surfaces,
  extraSources,
  cacheResources = NO_CACHE_RESOURCES,
  attachedIds,
  attachSurfaceRow,
  attachItem,
  onBrowse,
}: OperationEntityContextPaletteProps) {
  const [scope, setScope] = useState(ALL_CONTEXT_SCOPE);
  const [query, setQuery] = useState("");
  const [openCount, setOpenCount] = useState(0);
  const [attachError, setAttachError] = useState("");
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [widened, setWidened] = useState(NOTHING_WIDENED);
  // Each open starts clean, during render so the first frame is never stale.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setScope(ALL_CONTEXT_SCOPE);
      setQuery("");
      setAttachError("");
      setPending(new Set());
      setWidened(NOTHING_WIDENED);
      setOpenCount((count) => count + 1);
    }
  }

  const scopes = useMemo<ContextScopeChip[]>(() => {
    const chips = [
      ...surfaces.map((entry) => ({
        key: entry.surface.key,
        label: entry.label,
        icon: entry.icon,
        color: entry.color,
        title: entry.group ? `${entry.group} · ${entry.label}` : entry.label,
      })),
      ...extraSources.map((source) => ({ key: source.key, label: source.label, icon: source.icon })),
    ];
    const seen = new Set<string>();
    for (const chip of chips) {
      if (seen.has(chip.key)) throw new Error(`Duplicate context source key "${chip.key}"`);
      seen.add(chip.key);
    }
    return chips;
  }, [extraSources, surfaces]);

  const scoped = scope !== ALL_CONTEXT_SCOPE;
  const activeSurfaces = useMemo(
    () => (scoped ? surfaces.filter((entry) => entry.surface.key === scope) : surfaces),
    [scope, scoped, surfaces],
  );
  const activeExtras = useMemo(
    () => (scoped ? extraSources.filter((source) => source.key === scope) : extraSources),
    [extraSources, scope, scoped],
  );

  const search = useDebouncedRecord(query.trim(), SEARCH_DEBOUNCE_MS);
  const results = useQueries({
    queries: [
      ...activeSurfaces.map((entry) => {
        const key = entry.surface.key;
        const cache = cacheResources[key];
        if (cache) {
          const wide = widened.has(key);
          const limit = scoped ? SCOPED_CACHE_LIMIT : ALL_SCOPE_GROUP_LIMIT;
          return {
            queryKey: [QUERY_KEY, openCount, "cache", key, search, limit, wide],
            queryFn: async ({ signal }: { signal: AbortSignal }): Promise<SourceResult> => ({
              rows: [],
              items: await fetchCacheContextItems({ surface: entry.surface, resource: cache, query: search, limit, widened: wide, signal }),
              fetching: false,
            }),
            enabled: open,
            retry: false,
            staleTime: Infinity,
            gcTime: 30_000,
            placeholderData: (previous: SourceResult | undefined, previousQuery?: { queryKey: readonly unknown[] }) =>
              previousQuery?.queryKey[3] === key ? previous : undefined,
          };
        }
        const serverSearch = searchParameter(entry.listOperation) !== undefined;
        return {
          queryKey: [QUERY_KEY, openCount, "surface", key, serverSearch ? search : null],
          queryFn: async (): Promise<SourceResult> => ({
            rows: await fetchSurfaceRows(client, entry.listOperation, search),
            items: [],
            fetching: false,
          }),
          enabled: open,
          retry: false,
          staleTime: Infinity,
          gcTime: 30_000,
          // Keep the previous query's rows for this same source while the next
          // search is in flight; never another source's (query slots shift when
          // the scope changes).
          placeholderData: (previous: SourceResult | undefined, previousQuery?: { queryKey: readonly unknown[] }) =>
            previousQuery?.queryKey[3] === key ? previous : undefined,
        };
      }),
      ...activeExtras.map((source) => ({
        queryKey: [QUERY_KEY, openCount, "extra", source.key, search],
        queryFn: async (): Promise<SourceResult> => ({
          rows: [],
          items: await source.load(search),
          fetching: false,
        }),
        enabled: open,
        retry: false,
        staleTime: Infinity,
        gcTime: 30_000,
        placeholderData: (previous: SourceResult | undefined, previousQuery?: { queryKey: readonly unknown[] }) =>
          previousQuery?.queryKey[3] === source.key ? previous : undefined,
      })),
    ],
    combine: (queries): SourceResult[] =>
      queries.map((result) => ({
        rows: result.data?.rows ?? [],
        items: result.data?.items ?? [],
        fetching: result.isFetching,
        ...(result.error ? { error: errorText(result.error) } : {}),
      })),
  });

  const sources = useMemo<ContextPaletteSource[]>(() => {
    const surfaceSources = activeSurfaces.map((entry, index): ContextPaletteSource => {
      const result = results[index];
      const key = entry.surface.key;
      const cache = cacheResources[key];
      if (cache) {
        return {
          kind: "extra",
          key,
          label: entry.label,
          icon: entry.icon,
          match: "server",
          items: result?.items ?? [],
          loading: result?.fetching ?? true,
          ...(result?.error ? { error: result.error } : {}),
          ...(scoped && cache.widen && !widened.has(key) ? { widen: cache.widen.label } : {}),
          ...(scoped && cache.browse !== false ? { browse: true } : {}),
        };
      }
      return {
        kind: "surface",
        key: entry.surface.key,
        label: entry.label,
        icon: entry.icon,
        match: searchParameter(entry.listOperation) ? "server" : "client",
        surface: entry.surface,
        rows: result?.rows ?? [],
        loading: result?.fetching ?? true,
        ...(result?.error ? { error: result.error } : {}),
        ...(scoped ? { browse: true } : {}),
      };
    });
    const extras = activeExtras.map((source, index): ContextPaletteSource => {
      const result = results[activeSurfaces.length + index];
      return {
        kind: "extra",
        key: source.key,
        label: source.label,
        ...(source.icon ? { icon: source.icon } : {}),
        match: "server",
        items: result?.items ?? [],
        loading: result?.fetching ?? true,
        ...(result?.error ? { error: result.error } : {}),
      };
    });
    return [...surfaceSources, ...extras];
  }, [activeExtras, activeSurfaces, cacheResources, results, scoped, widened]);

  const widen = useCallback(
    (key: string) => setWidened((current) => new Set(current).add(key)),
    [],
  );

  const select = useCallback(
    (selection: ContextPaletteSelection) => {
      setAttachError("");
      if (selection.kind === "extra") {
        attachItem(selection.item);
        return;
      }
      const entry = surfaces.find((surface) => surface.surface.key === selection.sourceKey);
      const recordID = getClickyRowId(selection.row);
      if (!entry || !recordID) throw new Error(`Cannot attach a row of "${selection.sourceKey}" without an ID`);
      const contextID = entityContextItemID(entry.surface.key, recordID);
      setPending((current) => new Set(current).add(contextID));
      attachSurfaceRow(entry, selection.row)
        .catch((error: unknown) => setAttachError(errorText(error)))
        .finally(() =>
          setPending((current) => {
            const next = new Set(current);
            next.delete(contextID);
            return next;
          }),
        );
    },
    [attachItem, attachSurfaceRow, surfaces],
  );

  const blockedIds = useMemo(() => new Set([...attachedIds, ...pending]), [attachedIds, pending]);
  const groups = useMemo(
    () =>
      contextPaletteGroups({
        sources,
        query,
        attachedIds: blockedIds,
        ...(scoped ? {} : { limit: ALL_SCOPE_GROUP_LIMIT }),
        onSelect: select,
        onBrowse,
        onWiden: widen,
      }),
    [blockedIds, onBrowse, query, scoped, select, sources, widen],
  );

  const keys = useMemo(() => scopes.map((chip) => chip.key), [scopes]);
  const handleQueryChange = (value: string) => {
    const parsed = parseContextScope(value, scopes);
    if (parsed) {
      setScope(parsed.scopeKey);
      setQuery(parsed.query);
    } else {
      setQuery(value);
    }
  };
  const searching = results.some((result) => result.fetching);

  return (
    <CommandPalette
      open={open}
      onOpenChange={onOpenChange}
      hotkey={null}
      closeOnSelect={false}
      filter={false}
      size="lg"
      ariaLabel="Add context"
      groups={groups}
      emptyState={searching ? "Searching…" : "No matches"}
      customInput={(combobox) => (
        <OperationEntityContextPaletteInput
          combobox={combobox}
          scopes={scopes}
          scope={scope}
          query={query}
          onQueryChange={handleQueryChange}
          onScopeChange={setScope}
          onCycleScope={(direction) => setScope((current) => cycleContextScope(keys, current, direction))}
        />
      )}
      footer={
        <>
          {attachError ? (
            <div role="alert" className="mb-density-1 text-destructive">
              {attachError}
            </div>
          ) : null}
          <span>{`↵ attach · ⇥ scope · esc close · ${attachedIds.size} attached`}</span>
        </>
      }
    />
  );
}
