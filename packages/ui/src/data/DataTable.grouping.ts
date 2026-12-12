import type { ReactNode } from "react";

/** One contiguous run of rows sharing a group key, in post-sort order. */
export type DataTableGroup<T> = {
  key: string;
  rows: T[];
};

export type DataTableGroupMetaAlign = "start" | "end";

export type DataTableGrouping<T> = {
  /** Groups rows by the returned key. */
  getGroupKey: (row: T) => string;
  /** Human label for a group header. Defaults to the group key. */
  getGroupLabel?: (key: string, rows: T[]) => ReactNode;
  /** Summary rendered in the group header, placed by `metaAlign`. */
  getGroupMeta?: (key: string, rows: T[]) => ReactNode;
  /**
   * Where `getGroupMeta` sits in the header row. `"end"` (the default) pins it
   * to the trailing edge; `"start"` puts it immediately after the label and
   * count, which keeps a per-group aggregate next to the thing it aggregates
   * instead of a table-width away from it.
   */
  metaAlign?: DataTableGroupMetaAlign;
  /** Classes applied to the `getGroupMeta` wrapper. */
  metaClassName?: string;
  /** Whether a group starts collapsed. Defaults to expanded. */
  defaultCollapsed?: boolean | ((key: string, rows: T[]) => boolean);
  /** Reorders groups. Omit to keep first-appearance order, which follows the sort. */
  compareGroups?: (a: DataTableGroup<T>, b: DataTableGroup<T>) => number;
};

type DataTableGroupingModeBase = {
  /** Stable value used by the grouping picker and controlled state. */
  value: string;
  /** Text shown in the grouping picker. */
  label: string;
};

export type DataTableGroupingCustomMode<T> = DataTableGroupingModeBase &
  DataTableGrouping<T> & {
    type: "custom";
  };

export type DataTableGroupingColumnMode<T> = DataTableGroupingModeBase &
  Omit<DataTableGrouping<T>, "getGroupKey"> & {
    type: "column";
    /** Column key whose scalar value becomes the group key. */
    columnKey: string;
    /** Label used for null, undefined, or empty-string values. */
    emptyGroupLabel?: string;
  };

export type DataTableGroupingNoneMode = DataTableGroupingModeBase & {
  type: "none";
};

/** One selectable grouping strategy for DataTable's native picker. */
export type DataTableGroupingMode<T> =
  | DataTableGroupingCustomMode<T>
  | DataTableGroupingColumnMode<T>
  | DataTableGroupingNoneMode;

/**
 * Internal group key for null/undefined/empty column values. It is deliberately
 * not the `emptyGroupLabel`: a row whose column literally reads "Unassigned"
 * must not be bucketed with the rows that have no value at all. Rendered through
 * `dataTableGroupLabel`, so readers still see the configured label.
 */
export const DATA_TABLE_EMPTY_GROUP_KEY = "\u0000empty";

/** Header label for the empty group when a mode does not configure its own. */
export const DATA_TABLE_EMPTY_GROUP_LABEL = "(empty)";

/**
 * Maps an automatic group key back to its header label: the internal empty key
 * becomes the configured label, every other key is already its own label.
 */
export function dataTableGroupLabel(
  key: string,
  emptyGroupLabel?: string,
): string {
  if (key !== DATA_TABLE_EMPTY_GROUP_KEY) return key;
  return emptyGroupLabel ?? DATA_TABLE_EMPTY_GROUP_LABEL;
}

/** Converts an automatic column-group value to the stable string key DataTable requires. */
export function dataTableGroupKey(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return DATA_TABLE_EMPTY_GROUP_KEY;
  }
  switch (typeof value) {
    case "string":
    case "number":
    case "boolean":
    case "bigint":
      return String(value);
    default:
      throw new Error(
        `DataTable automatic grouping requires scalar values; received ${Array.isArray(value) ? "array" : typeof value}`,
      );
  }
}

/**
 * Keys of the groups from the root down to one node. The empty path is the root
 * level itself, so a host's `loadGroup([])` returns the top-level groups.
 */
export type LazyGroupPath = readonly string[];

/** One group the host has counted but whose children are not loaded yet. */
export type LazyGroupNode<M = unknown> = {
  /** Identity among siblings; the path of keys addresses the node. */
  key: string;
  label: ReactNode;
  /** Rows in the whole group, descendants included, however few are loaded. */
  count: number;
  /** Host data handed back to `renderGroupMeta` (running totals, a cursor). */
  meta?: M;
};

/** What the tree passes to `loadGroup` besides the path. */
export type LazyGroupRequest = {
  /** The `nextCursor` of the previous page; undefined for a group's first page. */
  cursor: string | undefined;
  /** Zero-based index of the page being asked for, for offset-paged hosts. */
  page: number;
  pageSize: number;
  /** Aborted when the group unmounts or a refresh supersedes this request. */
  signal: AbortSignal;
};

/**
 * One page of a group's children: sub-groups or leaf rows. `total` counts every
 * child at this level (not descendants), which is how the tree knows whether
 * "load more" is still owed.
 */
export type LazyGroupPage<T, M = unknown> =
  | { kind: "groups"; groups: LazyGroupNode<M>[]; total: number; nextCursor?: string }
  | { kind: "rows"; rows: T[]; total: number; nextCursor?: string };

/** The scope id of "every row the filters match", the widest selection scope. */
export const LAZY_GROUP_ALL_SCOPE_ID = "all";

/** Stable string for a group path, used for expansion and load state. */
export function lazyGroupPathKey(path: LazyGroupPath): string {
  return JSON.stringify(path);
}

/**
 * The `DataTableSelectAllScope.id` for selecting one whole group, or every row
 * when `path` is empty. Round-trips through `parseLazyGroupScopeId`, so a host
 * can keep the selected scope as a plain string in state or the URL.
 */
export function lazyGroupScopeId(path: LazyGroupPath): string {
  return path.length === 0 ? LAZY_GROUP_ALL_SCOPE_ID : `group:${lazyGroupPathKey(path)}`;
}

/** Inverse of `lazyGroupScopeId`; throws on an id this module did not produce. */
export function parseLazyGroupScopeId(id: string): LazyGroupPath {
  if (id === LAZY_GROUP_ALL_SCOPE_ID) return [];
  const encoded = id.startsWith("group:") ? id.slice("group:".length) : undefined;
  const parsed: unknown = encoded === undefined ? undefined : JSON.parse(encoded);
  if (!Array.isArray(parsed) || parsed.length === 0 || !parsed.every((key) => typeof key === "string")) {
    throw new Error(`"${id}" is not a lazy group scope id`);
  }
  return parsed as string[];
}

export function lazyGroupLoadedCount<T, M>(page: LazyGroupPage<T, M>): number {
  return page.kind === "groups" ? page.groups.length : page.rows.length;
}

/** Whether the host still owes children beyond what has been loaded. */
export function lazyGroupHasMore<T, M>(page: LazyGroupPage<T, M>): boolean {
  return lazyGroupLoadedCount(page) < page.total;
}

/**
 * Appends a follow-up page to what is loaded. Total and cursor come from the
 * newest page; the kind may not change, since a group's children are either all
 * sub-groups or all rows.
 */
export function appendLazyGroupPage<T, M>(
  current: LazyGroupPage<T, M>,
  next: LazyGroupPage<T, M>,
): LazyGroupPage<T, M> {
  const nextCursor = next.nextCursor === undefined ? {} : { nextCursor: next.nextCursor };
  if (current.kind === "groups" && next.kind === "groups") {
    return { kind: "groups", groups: [...current.groups, ...next.groups], total: next.total, ...nextCursor };
  }
  if (current.kind === "rows" && next.kind === "rows") {
    return { kind: "rows", rows: [...current.rows, ...next.rows], total: next.total, ...nextCursor };
  }
  throw new Error(`loadGroup returned ${next.kind} for a group that already loaded ${current.kind}`);
}

/**
 * Buckets `records` by `getGroupKey`, preserving first-appearance order so
 * grouping never fights the active sort. Pure — no React, no DOM.
 */
export function groupRecords<T>(
  records: readonly T[],
  getGroupKey: (row: T) => string,
): Array<DataTableGroup<T>> {
  const byKey = new Map<string, T[]>();
  for (const record of records) {
    const key = getGroupKey(record);
    const bucket = byKey.get(key);
    if (bucket) bucket.push(record);
    else byKey.set(key, [record]);
  }
  return Array.from(byKey, ([key, rows]) => ({ key, rows }));
}

/** Resolves `defaultCollapsed` for one group. */
export function isGroupCollapsedByDefault<T>(
  group: DataTableGroup<T>,
  defaultCollapsed: DataTableGrouping<T>["defaultCollapsed"],
): boolean {
  if (typeof defaultCollapsed === "function") {
    return defaultCollapsed(group.key, group.rows);
  }
  return defaultCollapsed === true;
}
