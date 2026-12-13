import { useEffect, useId, useMemo, type ReactNode } from "react";
import { UiChevronDown, UiChevronRight } from "../icons";
import { cn } from "../lib/utils";
import { useTreeExpansion, type TreeExpansion } from "../lib/tree-rows";
import {
  DataTable,
  type DataTableColumn,
  type DataTableProps,
  type DataTableRowSelection,
  type DataTableSelectAllScope,
} from "./DataTable";
import {
  LAZY_GROUP_ALL_SCOPE_ID,
  lazyGroupHasMore,
  lazyGroupLoadedCount,
  lazyGroupPathKey,
  lazyGroupScopeId,
  type DataTableGroupMetaAlign,
  type LazyGroupNode,
  type LazyGroupPage,
  type LazyGroupPath,
  type LazyGroupRequest,
} from "./DataTable.grouping";
import { Icon } from "./Icon";
import { useLazyGroupLoader } from "./use-lazy-group-loader";

/** Where a group sits, handed to `renderGroupMeta`. */
export type LazyGroupContext = {
  /** Keys from the root down to and including this group. */
  path: LazyGroupPath;
  /** Zero for a top-level group. */
  depth: number;
};

/** `LazyGroupContext` plus what `defaultExpanded` needs to open a lone group. */
export type LazyGroupExpandContext = LazyGroupContext & {
  /** Groups at this level (`page.total`), not just the loaded ones. */
  siblings: number;
};

/** A scope the host is asked to resolve: one group, or everything matched. */
export type LazyGroupScope = {
  /** `lazyGroupScopeId(path)`; `LAZY_GROUP_ALL_SCOPE_ID` for everything matched. */
  id: string;
  /** Empty for everything matched. */
  path: LazyGroupPath;
  total: number;
};

export type LazyGroupSelection<T extends Record<string, unknown>> = {
  /** Selected row ids across every group; one selection spans the whole tree. */
  selectedRowIds: readonly string[];
  onSelectionChange: (selectedRowIds: string[], selectedRows: T[]) => void;
  isRowSelectable?: (row: T) => boolean;
  /**
   * Rows matched across the whole tree. It adds the widest scope, which the
   * tables measure "N of M selected" against; omit it and the outermost group is
   * the widest scope on offer.
   */
  matchedTotal?: number;
  /**
   * The logical scope the host has selected (`lazyGroupScopeId(path)`). Only the
   * tables that offer that scope show it as selected: a group's scope is shown
   * by that group's table, everything-matched by all of them. While a scope is
   * selected its tables ignore per-row toggles, so the host should clear the
   * scope when the row selection changes.
   */
  selectedScopeId?: string;
  /**
   * "Select all N in <group>" or "Select all N": the host either resolves the
   * rows into `onSelectionChange` or records the scope as `selectedScopeId`.
   */
  onSelectScope: (scope: LazyGroupScope) => void;
  /** True while a scope is still resolving. */
  loading?: boolean;
  /** Plural noun in the selection notice. Defaults to the tree's `noun`. */
  noun?: string;
};

/** A leaf group's rows with the DataTable props the tree prepared for them. */
export type LazyGroupLeaf<T extends Record<string, unknown>, M = unknown> = {
  path: LazyGroupPath;
  /** The group these rows belong to; undefined when the root itself returns rows. */
  group: LazyGroupNode<M> | undefined;
  rows: T[];
  total: number;
  tableProps: DataTableProps<T>;
};

export type LazyGroupTreeProps<T extends Record<string, unknown>, M = unknown> = {
  /**
   * Loads the children of the group at `path` (`[]` is the root). Return
   * `kind: "groups"` for sub-groups or `kind: "rows"` for leaf rows; the tree
   * pages each group with `request.cursor` / `request.page`.
   */
  loadGroup: (path: LazyGroupPath, request: LazyGroupRequest) => Promise<LazyGroupPage<T, M>>;
  /**
   * Identifies the inputs `loadGroup` closes over (filters, group-by, sort).
   * When it changes every open group refetches its first page and keeps its old
   * rows on screen until the new ones arrive; expansion never resets. To start
   * over, remount the tree or clear `expanded`.
   */
  refreshKey: string;
  /** Children requested per page, per group. Defaults to 50. */
  pageSize?: number;
  columns: DataTableColumn<T>[];
  getRowId: (row: T) => string;
  /** Plural noun for a group's count, "5 requests". Defaults to "rows". */
  noun?: string;
  /** Shown when the root has no groups, and in a leaf with no rows. */
  emptyMessage?: string;
  className?: string;
  /** Controlled open groups, keyed by `lazyGroupPathKey(path)`. Requires `onExpandedChange`. */
  expanded?: TreeExpansion;
  onExpandedChange?: (next: TreeExpansion) => void;
  /** Whether a group without an override starts open. Defaults to closed. */
  defaultExpanded?: boolean | ((group: LazyGroupNode<M>, context: LazyGroupExpandContext) => boolean);
  /** Running totals and the like, beside each group's header. */
  renderGroupMeta?: (group: LazyGroupNode<M>, context: LazyGroupContext) => ReactNode;
  /** `"end"` (the default) pins meta to the trailing edge, `"start"` puts it after the count. */
  metaAlign?: DataTableGroupMetaAlign;
  /** Plain-text name of a group for button names. Defaults to a string label, else its key. */
  getGroupName?: (group: LazyGroupNode<M>) => string;
  selection?: LazyGroupSelection<T>;
  /** Replaces the default `<DataTable {...tableProps} />` for a leaf group. */
  renderLeaf?: (leaf: LazyGroupLeaf<T, M>) => ReactNode;
};

type Shared<T extends Record<string, unknown>, M> = {
  props: LazyGroupTreeProps<T, M>;
  loader: ReturnType<typeof useLazyGroupLoader<T, M>>;
  expansion: ReturnType<typeof useTreeExpansion<{ group: LazyGroupNode<M>; context: LazyGroupExpandContext }>>;
  noun: string;
  groupName: (group: LazyGroupNode<M>) => string;
};

const DEFAULT_PAGE_SIZE = 50;

/**
 * A group tree whose groups, counts and rows all come from the host, one page at
 * a time. Top-level groups load on mount, a group's children load when it opens
 * and each group pages on its own ("Load more"), so a table never needs the rows
 * of another group, let alone every page. Leaf rows render in one DataTable per
 * group with the built-in bulk bar off: the host mounts a single
 * `SelectionActionBar`, and `selection` wires every leaf's select-all to scopes
 * the host can resolve server-side (the group, its ancestors, everything matched).
 */
export function LazyGroupTree<T extends Record<string, unknown>, M = unknown>(props: LazyGroupTreeProps<T, M>) {
  const { loadGroup, refreshKey, pageSize = DEFAULT_PAGE_SIZE, expanded, onExpandedChange, defaultExpanded, getGroupName, className } = props;
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new Error(`LazyGroupTree pageSize must be a positive integer; received ${pageSize}`);
  }
  const loader = useLazyGroupLoader<T, M>({ loadGroup, pageSize, refreshKey });
  const expansion = useTreeExpansion<{ group: LazyGroupNode<M>; context: LazyGroupExpandContext }>({
    ...(expanded !== undefined ? { expanded } : {}),
    ...(onExpandedChange ? { onExpandedChange } : {}),
    ...(defaultExpanded !== undefined
      ? {
          defaultExpanded:
            typeof defaultExpanded === "function"
              ? ({ group, context }: { group: LazyGroupNode<M>; context: LazyGroupExpandContext }) => defaultExpanded(group, context)
              : defaultExpanded,
        }
      : {}),
  });
  const shared: Shared<T, M> = {
    props,
    loader,
    expansion,
    noun: props.noun ?? "rows",
    groupName: getGroupName ?? ((group) => (typeof group.label === "string" ? group.label : group.key)),
  };
  const root = loader.states[lazyGroupPathKey([])];
  return (
    <div
      data-lazy-group-tree=""
      className={cn("min-h-0 space-y-2", className)}
      aria-busy={root && (root.status === "loading" || root.status === "refreshing") ? true : undefined}
    >
      <LazyGroupLevel shared={shared} path={ROOT_PATH} ancestors={[]} />
    </div>
  );
}

const ROOT_PATH: LazyGroupPath = [];

type LevelProps<T extends Record<string, unknown>, M> = {
  shared: Shared<T, M>;
  path: LazyGroupPath;
  /** The group nodes along `path`, outermost first; `ancestors[i]` sits at `path.slice(0, i + 1)`. */
  ancestors: LazyGroupNode<M>[];
};

function LazyGroupLevel<T extends Record<string, unknown>, M>({ shared, path, ancestors }: LevelProps<T, M>) {
  const { loader } = shared;
  const pathKey = lazyGroupPathKey(path);
  const { ensure, refreshKey } = loader;
  useEffect(() => {
    ensure(path);
  }, [ensure, path, refreshKey]);

  const state = loader.states[pathKey];
  if (!state?.page) {
    return state?.error ? (
      <LoadError error={state.error} onRetry={() => loader.retry(path)} />
    ) : (
      <p role="status" className="px-3 py-6 text-sm text-muted-foreground">Loading…</p>
    );
  }
  const { page } = state;
  const owner = ancestors.at(-1);
  const name = owner ? shared.groupName(owner) : undefined;
  const footer = (
    <>
      {lazyGroupHasMore(page) ? (
        <LoadMore
          loaded={lazyGroupLoadedCount(page)}
          total={page.total}
          loading={state.status === "more"}
          label={`Load more${page.kind === "groups" ? " groups" : ""}${name ? ` in ${name}` : ""}`}
          onClick={() => loader.loadMore(path)}
        />
      ) : null}
      {state.error ? <LoadError error={state.error} onRetry={() => loader.retry(path)} /> : null}
    </>
  );

  if (page.kind === "rows") {
    return (
      <div className="space-y-1">
        <LazyGroupRows shared={shared} path={path} ancestors={ancestors} rows={page.rows} total={page.total} />
        {footer}
      </div>
    );
  }
  if (page.groups.length === 0) {
    return <p className="px-3 py-6 text-sm text-muted-foreground">{shared.props.emptyMessage ?? "No data"}</p>;
  }
  return (
    <div className={cn("space-y-2", path.length > 0 && "border-l pl-3")}>
      {page.groups.map((group) => (
        <LazyGroupBranch key={group.key} shared={shared} parent={path} group={group} ancestors={ancestors} siblings={page.total} />
      ))}
      {footer}
    </div>
  );
}

function LazyGroupBranch<T extends Record<string, unknown>, M>({
  shared,
  parent,
  group,
  ancestors,
  siblings,
}: Omit<LevelProps<T, M>, "path"> & { parent: LazyGroupPath; group: LazyGroupNode<M>; siblings: number }) {
  const path = useMemo(() => [...parent, group.key], [parent, group.key]);
  const pathKey = lazyGroupPathKey(path);
  const context: LazyGroupExpandContext = { path, depth: parent.length, siblings };
  const open = shared.expansion.isOpen({ group, context }, pathKey, parent.length);
  const bodyId = useId();
  const name = shared.groupName(group);
  const meta = shared.props.renderGroupMeta?.(group, { path, depth: parent.length });
  const status = shared.loader.states[pathKey]?.status;

  return (
    <section data-lazy-group={pathKey} className="rounded-md border bg-background">
      <div className="flex items-center gap-2 px-3 py-2 text-sm">
        <button
          type="button"
          aria-expanded={open}
          {...(open ? { "aria-controls": bodyId } : {})}
          className="flex min-w-0 items-center gap-2 text-left"
          onClick={() => shared.expansion.set(pathKey, !open)}
        >
          <Icon icon={open ? UiChevronDown : UiChevronRight} className="shrink-0 text-xs text-muted-foreground" />
          <span className="truncate font-medium">{group.label}</span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {group.count.toLocaleString()} {shared.noun}
          </span>
        </button>
        {meta != null ? (
          <div className={cn("min-w-0 text-sm", (shared.props.metaAlign ?? "end") === "end" && "ml-auto")}>{meta}</div>
        ) : null}
      </div>
      {open ? (
        <div
          id={bodyId}
          role="group"
          aria-label={name}
          aria-busy={status === "loading" || status === "refreshing" ? true : undefined}
          className="border-t p-2"
        >
          <LazyGroupLevel shared={shared} path={path} ancestors={[...ancestors, group]} />
        </div>
      ) : null}
    </section>
  );
}

function LazyGroupRows<T extends Record<string, unknown>, M>({
  shared,
  path,
  ancestors,
  rows,
  total,
}: LevelProps<T, M> & { rows: T[]; total: number }) {
  const { props } = shared;
  const group = ancestors.at(-1);
  const { selection } = props;
  let rowSelection: DataTableRowSelection<T> | undefined;
  if (selection) {
    const scopes = leafScopes({ path, ancestors, selection, groupName: shared.groupName });
    const selectedScopeId = scopes.find((scope) => scope.id === selection.selectedScopeId)?.id;
    rowSelection = {
      selectedRowIds: selection.selectedRowIds,
      onSelectionChange: selection.onSelectionChange,
      ...(selection.isRowSelectable ? { isRowSelectable: selection.isRowSelectable } : {}),
      selectAllPages: {
        scopes,
        noun: selection.noun ?? shared.noun,
        ...(selection.loading ? { loading: true } : {}),
        ...(selectedScopeId ? { selectedScopeId } : {}),
      },
    };
  }
  const tableProps: DataTableProps<T> = {
    data: rows,
    columns: props.columns,
    getRowId: props.getRowId,
    autoFilter: false,
    showGlobalFilter: false,
    selectionBar: false,
    ...(props.emptyMessage !== undefined ? { emptyMessage: props.emptyMessage } : {}),
    ...(rowSelection ? { rowSelection } : {}),
  };
  return <>{props.renderLeaf ? props.renderLeaf({ path, group, rows, total, tableProps }) : <DataTable<T> {...tableProps} />}</>;
}

/**
 * The scopes one leaf table can widen its selection to, narrowest first: its
 * own group, each ancestor, then everything matched. A scope no wider than the
 * one inside it would read as a second button for the same rows, so it is left
 * out, unless the host has it selected (a selected scope must be on offer).
 */
function leafScopes<T extends Record<string, unknown>, M>({
  path,
  ancestors,
  selection,
  groupName,
}: {
  path: LazyGroupPath;
  ancestors: LazyGroupNode<M>[];
  selection: LazyGroupSelection<T>;
  groupName: (group: LazyGroupNode<M>) => string;
}): DataTableSelectAllScope[] {
  const wideToNarrow: DataTableSelectAllScope[] = [];
  let widest = Infinity;
  const offer = (scope: DataTableSelectAllScope & { id: string; total: number }) => {
    if (scope.total >= widest && scope.id !== selection.selectedScopeId) return;
    widest = Math.min(widest, scope.total);
    wideToNarrow.push(scope);
  };
  if (selection.matchedTotal !== undefined) {
    offer({
      id: LAZY_GROUP_ALL_SCOPE_ID,
      total: selection.matchedTotal,
      onSelectAll: () => selection.onSelectScope({ id: LAZY_GROUP_ALL_SCOPE_ID, path: [], total: selection.matchedTotal! }),
    });
  }
  for (let depth = 1; depth <= path.length; depth += 1) {
    const group = ancestors[depth - 1]!;
    const scopePath = path.slice(0, depth);
    const id = lazyGroupScopeId(scopePath);
    offer({
      id,
      total: group.count,
      label: `Select all ${group.count.toLocaleString()} in ${groupName(group)}`,
      onSelectAll: () => selection.onSelectScope({ id, path: scopePath, total: group.count }),
    });
  }
  return wideToNarrow.reverse();
}

function LoadMore({ loaded, total, loading, label, onClick }: { loaded: number; total: number; loading: boolean; label: string; onClick: () => void }) {
  return (
    <div className="flex justify-center px-2 py-1">
      <button
        type="button"
        aria-label={label}
        disabled={loading}
        onClick={onClick}
        className="rounded-md border border-border bg-background px-3 py-1 text-xs font-medium text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "Loading…" : `Load more (${loaded.toLocaleString()} of ${total.toLocaleString()} loaded)`}
      </button>
    </div>
  );
}

function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      <span className="min-w-0 flex-1">{error.message}</span>
      <button type="button" onClick={onRetry} className="rounded-md border border-border bg-background px-2 py-0.5 text-xs font-medium text-foreground hover:bg-accent">
        Retry
      </button>
    </div>
  );
}
