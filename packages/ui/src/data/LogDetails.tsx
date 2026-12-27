import { useMemo, useState } from "react";
import type { DataTableColumn } from "./DataTable";
import { getFilterTokens } from "./data-table-utils";
import { Properties, type PropertiesAction, type PropertiesItem } from "./Properties";
import { TagActionsProvider, TagPropertiesList } from "./cells/TagList";
import { normalizeTags, splitTagToken, type TagActionsContextValue } from "./cells/tag-utils";
import { formatPropertyLabel } from "./properties-utils";
import type { LogsTableRow } from "./logs-normalize";
import { asRecord } from "./log-utils";
import { UiChevronDown, UiChevronRight, UiZoomIn, UiZoomOut } from "../icons";
import { copyPropertyAction } from "./properties-copy";

const TAGS_PATH = "details.tags";

// Key column shrinks to its content (no min/fixed width), never wider than 30ch.
const DETAIL_GRID_TEMPLATE = "fit-content(30ch) minmax(0, 1fr)";

/**
 * Maps a detail field path, `details.<columnKey>` or `details.attributes.<columnKey>`,
 * to its column key. Returns undefined for deeper paths and the tags array,
 * which have their own filter affordances.
 */
function fieldColumnKey(path: string): string | undefined {
  if (!path.startsWith("details.") || path === TAGS_PATH) return undefined;
  const rest = path.replace(/^details\.(attributes\.)?/, "");
  return rest && !rest.includes(".") ? rest : undefined;
}

export function LogDetails({
  row,
  filterActions,
  columns,
}: {
  row: LogsTableRow;
  filterActions: Record<string, TagActionsContextValue>;
  columns: DataTableColumn<LogsTableRow>[];
}) {
  const [openPaths, setOpenPaths] = useState<Record<string, boolean>>({});
  const setPathOpen = (path: string, open: boolean) => {
    setOpenPaths((current) => ({ ...current, [path]: open }));
  };
  const details = useMemo(() => buildProcessedLogDetails(row), [row]);

  const labelForPath = (path: string) => formatPropertyLabel(path.split(".").pop() ?? path);

  const columnByKey = useMemo(
    () => new Map(columns.map((column) => [column.key, column])),
    [columns],
  );

  // Include/exclude is wired only for fields whose column is a multi/nested-multi
  // (tristate) filter; other columns (high-cardinality text, number, timestamp)
  // don't honor multiFilters, so they get no filter actions. The toggle token
  // must match the column's filter token (e.g. a status column maps "INFO" to a
  // normalized status), so it is derived via getFilterTokens rather than the
  // displayed value.
  const fieldFilter = (
    path: string,
  ): { actions: TagActionsContextValue; token: string } | undefined => {
    const key = fieldColumnKey(path);
    if (!key) return undefined;
    const actions = ownActions(filterActions, key);
    if (!actions) return undefined;
    // A field need not be a column for the server to filter on it.
    const column = columnByKey.get(key);
    const token = column ? getFilterTokens(row, column)[0] : shownText(details, path, key);
    return token ? { actions, token } : undefined;
  };

  const prefixActions: PropertiesAction<unknown>[] = [
    {
      id: "expand",
      icon: UiChevronRight,
      label: (key) => `Expand ${labelForPath(key)}`,
      visible: (_k, _v, item) => !!item.expandable,
      disabled: (_k, _v, item) => !!item.expanded,
      onClick: (_k, _v, item) => item.onToggle?.(true),
    },
    {
      id: "collapse",
      icon: UiChevronDown,
      label: (key) => `Collapse ${labelForPath(key)}`,
      visible: (_k, _v, item) => !!item.expandable,
      disabled: (_k, _v, item) => !item.expanded,
      onClick: (_k, _v, item) => item.onToggle?.(false),
    },
    {
      id: "include",
      icon: UiZoomIn,
      label: (key) => `Include ${labelForPath(key)}`,
      visible: (key) => !!fieldFilter(key),
      onClick: (key) => {
        const filter = fieldFilter(key);
        filter?.actions.toggleInclude(filter.token);
      },
    },
    {
      id: "exclude",
      icon: UiZoomOut,
      label: (key) => `Exclude ${labelForPath(key)}`,
      visible: (key) => !!fieldFilter(key),
      onClick: (key) => {
        const filter = fieldFilter(key);
        filter?.actions.toggleExclude(filter.token);
      },
    },
  ];

  // Copy sits immediately after the value (suffix), separate from the leading
  // expand/collapse/include/exclude controls.
  const suffixActions: PropertiesAction<unknown>[] = [
    copyPropertyAction({
      label: (key) => `Copy ${labelForPath(key)}`,
      visible: (key) => key !== TAGS_PATH,
    }),
  ];

  const renderLabel = (key: string) => labelForPath(key);
  const renderValue = (key: string, value: unknown, item: PropertiesItem<unknown>) => {
    if (key === TAGS_PATH) {
      const count = Array.isArray(value) ? value.length : 0;
      return <span className="font-mono text-muted-foreground">[{count} tags]</span>;
    }
    return item.expandable ? <LogValueSummary value={value} /> : <LogScalarValue value={value} />;
  };

  const toItems = (value: unknown, path: string, depth: number): PropertiesItem<unknown>[] =>
    getValueEntries(value).map(([key, entryValue]) => {
      const entryPath = `${path}.${String(key)}`;
      const isTags = entryPath === TAGS_PATH;
      const expandable = isTags || isExpandableValue(entryValue);
      const open = openPaths[entryPath] ?? depth < 1;
      return {
        key: entryPath,
        value: entryValue,
        expandable,
        expanded: open,
        onToggle: (next) => setPathOpen(entryPath, next),
        renderChildren: () =>
          isTags ? (
            <TagPropertiesList
              tags={normalizeTags(entryValue as string[])}
              gridTemplateColumns={DETAIL_GRID_TEMPLATE}
            />
          ) : (
            <Properties
              density="compact"
              items={toItems(entryValue, entryPath, depth + 1)}
              renderLabel={renderLabel}
              renderValue={renderValue}
              prefixActions={prefixActions}
              suffixActions={suffixActions}
              gridTemplateColumns={DETAIL_GRID_TEMPLATE}
              className="mt-density-1"
            />
          ),
      };
    });

  const properties = (
    <Properties
      density="compact"
      items={toItems(details, "details", 0)}
      renderLabel={renderLabel}
      renderValue={renderValue}
      prefixActions={prefixActions}
      suffixActions={suffixActions}
      gridTemplateColumns={DETAIL_GRID_TEMPLATE}
    />
  );

  const tagActions = filterActions["tags"] ?? tagActionsByKey(filterActions);
  return (
    <div className="space-y-density-3 text-xs">
      <TagActionsProvider value={tagActions}>{properties}</TagActionsProvider>
    </div>
  );
}

/** The text a field shows, which a JSON message may have set over the stored one. */
function shownText(details: Record<string, unknown>, path: string, key: string): string | undefined {
  const fields = path.startsWith("details.attributes.") ? asRecord(details.attributes) : details;
  const value = fields?.[key];
  return typeof value === "string" ? value : undefined;
}

/** Log fields name anything, "constructor" included. */
const ownActions = (filterActions: Record<string, TagActionsContextValue>, key: string) =>
  Object.hasOwn(filterActions, key) ? filterActions[key] : undefined;

/** Filters a `key=value` tag through the filter named by its key. */
function tagActionsByKey(filterActions: Record<string, TagActionsContextValue>): TagActionsContextValue {
  const find = (token: string) => {
    const { key, value } = splitTagToken(token);
    return { actions: ownActions(filterActions, key), value };
  };
  return {
    canFilter: (token) => find(token).actions !== undefined,
    getMode: (token) => {
      const { actions, value } = find(token);
      return actions?.getMode(value) ?? "neutral";
    },
    toggleInclude: (token) => {
      const { actions, value } = find(token);
      actions?.toggleInclude(value);
    },
    toggleExclude: (token) => {
      const { actions, value } = find(token);
      actions?.toggleExclude(value);
    },
  };
}

function LogValueSummary({ value }: { value: unknown }) {
  if (Array.isArray(value)) {
    return <span className="font-mono text-muted-foreground">[{value.length} items]</span>;
  }
  const record = asRecord(value);
  if (record) {
    const count = Object.keys(record).length;
    return (
      <span className="font-mono text-muted-foreground">
        {"{ "}
        {count} properties{" }"}
      </span>
    );
  }
  return <LogScalarValue value={value} />;
}

function LogScalarValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return <span className="font-mono italic text-muted-foreground">null</span>;
  }

  if (typeof value === "string") {
    return (
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-foreground">
        {value}
      </pre>
    );
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return <span className="font-mono text-blue-700 dark:text-blue-400">{String(value)}</span>;
  }

  return (
    <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-foreground">
      {stablePrettyString(value)}
    </pre>
  );
}

function getValueEntries(value: unknown): Array<[string | number, unknown]> {
  if (Array.isArray(value)) {
    return value.map((entry, index) => [index, entry]);
  }
  return Object.entries(asRecord(value) ?? {});
}

function isExpandableValue(value: unknown) {
  return getValueEntries(value).length > 0;
}

function stablePrettyString(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function buildProcessedLogDetails(row: LogsTableRow): Record<string, unknown> {
  const attributes = buildProcessedLogAttributes(row);
  return stripEmptyProperties({
    timestamp: row.timestamp,
    level: row.level,
    pod: row.pod,
    logger: row.logger,
    thread: row.thread,
    message: row.message,
    tags: row.tags,
    ...(Object.keys(attributes).length > 0 ? { attributes } : {}),
  });
}

function buildProcessedLogAttributes(row: LogsTableRow): Record<string, unknown> {
  const attributes = {
    ...asRecord(row.raw),
    ...asRecord(row.parsedLine),
  };
  const hiddenKeys = new Set([
    "@timestamp",
    "container",
    "event.dataset",
    "labels",
    "level",
    "line",
    "log.level",
    "log.logger",
    "logger",
    "message",
    "msg",
    "pod",
    "process.thread.name",
    "service",
    "service.name",
    "severity",
    "thread",
    "time",
    "timestamp",
  ]);

  return stripEmptyProperties(
    Object.fromEntries(Object.entries(attributes).filter(([key]) => !hiddenKeys.has(key))),
  );
}

function stripEmptyProperties(record: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(record).filter(([, value]) => {
      if (value == null) return false;
      if (typeof value === "string") return value.trim().length > 0;
      if (Array.isArray(value)) return value.length > 0;
      return true;
    }),
  );
}
