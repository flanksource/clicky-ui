import { createElement } from "react";
import type { ClickyRow } from "../data/Clicky";
import type { StaticIconComponent } from "../data/Icon";
import type { ChatContextItem } from "../data/ai/context";
import { UiTable } from "../icons";
import {
  defaultCommandFilter,
  filterCommandGroups,
  type CommandGroup,
  type CommandItem,
} from "../overlay/CommandPalette.model";
import type { ClickySurface } from "./types";
import { clickyNodeText, getClickyRowId } from "./rowNavigation";

const LABEL_KEYS = [
  "name",
  "title",
  "ref",
  "rule",
  "type",
  "reference",
] as const;

export function entityContextItemID(surfaceKey: string, recordID: string) {
  return `entity:${surfaceKey}:${recordID}`;
}

export function clickyRowRecord(row: ClickyRow): Record<string, string> {
  return Object.fromEntries(
    Object.entries(row.cells)
      .map(([key, value]) => [key, clickyNodeText(value).trim()] as const)
      .filter(([, value]) => value !== ""),
  );
}

export function contextItemFromEntityRow(
  surface: ClickySurface,
  row: ClickyRow,
  record: unknown,
): ChatContextItem | undefined {
  const recordID = getClickyRowId(row);
  if (!recordID) return undefined;

  const rowRecord = clickyRowRecord(row);
  const entries = Object.entries(rowRecord);
  const byLowerKey = new Map(
    entries.map(([key, value]) => [key.toLowerCase(), { key, value }]),
  );
  const labelEntry = LABEL_KEYS.map((key) => byLowerKey.get(key)).find(
    (entry) => entry?.value,
  );
  const label = labelEntry?.value ?? recordID;
  const excluded = new Set([
    "_id",
    "id",
    "guid",
    labelEntry?.key.toLowerCase() ?? "",
  ]);
  const fields = Object.fromEntries(
    entries
      .filter(
        ([key, value]) => value !== "" && !excluded.has(key.toLowerCase()),
      )
      .slice(0, 3),
  );

  return {
    id: entityContextItemID(surface.key, recordID),
    type: surface.key,
    label,
    ...(Object.keys(fields).length ? { fields } : {}),
    payload: {
      surfaceKey: surface.key,
      surfaceTitle: surface.title,
      entity: surface.entity,
      id: recordID,
      record,
    },
  };
}

/**
 * A host-supplied, non-surface context source (pull requests, say). `load` is
 * called with the current query (debounced) and returns items that are attached
 * exactly as returned. A rejection is shown inline in the source's group.
 */
export type EntityContextExtraSource = {
  key: string;
  label: string;
  icon?: string | StaticIconComponent;
  load: (query: string) => Promise<ChatContextItem[]>;
};

/** The scope of the "All" chip: every source at once. */
export const ALL_CONTEXT_SCOPE = "";

type ContextPaletteSourceBase = {
  key: string;
  label: string;
  icon?: string | StaticIconComponent;
  /** `server`: rows already match the query. `client`: matched here. */
  match: "server" | "client";
  loading?: boolean;
  error?: string;
  /** Appends a row that searches this source again, wider; the row's label. */
  widen?: string;
  /** Appends the "Browse <label> table…" escape hatch. */
  browse?: boolean;
};

export type ContextPaletteSource =
  | (ContextPaletteSourceBase & {
      kind: "surface";
      surface: ClickySurface;
      rows: ClickyRow[];
    })
  | (ContextPaletteSourceBase & { kind: "extra"; items: ChatContextItem[] });

export type ContextPaletteSelection =
  | { kind: "surface"; sourceKey: string; row: ClickyRow }
  | { kind: "extra"; sourceKey: string; item: ChatContextItem };

export type ContextPaletteGroupsInput = {
  sources: ContextPaletteSource[];
  query: string;
  attachedIds: ReadonlySet<string>;
  /** Rows shown per group; omit to show every row (a scoped palette). */
  limit?: number;
  onSelect: (selection: ContextPaletteSelection) => void;
  onBrowse: (surfaceKey: string) => void;
  onWiden?: (sourceKey: string) => void;
};

const badge = (label: string) =>
  createElement(
    "span",
    {
      className:
        "shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground",
    },
    label,
  );

function commandItem(
  source: ContextPaletteSource,
  commandId: string,
  item: ChatContextItem,
  recordID: string,
  attachedIds: ReadonlySet<string>,
  onSelect: () => void,
): CommandItem {
  const fieldValues = Object.values(item.fields ?? {});
  const attached = attachedIds.has(item.id);
  return {
    id: commandId,
    label: item.label,
    ...(fieldValues.length ? { description: fieldValues.join(" · ") } : {}),
    keywords: [recordID, ...fieldValues],
    ...(source.icon ? { icon: source.icon } : {}),
    ...(attached ? { disabled: true, trailing: badge("Attached") } : {}),
    onSelect,
  };
}

function surfaceRowItems(
  source: Extract<ContextPaletteSource, { kind: "surface" }>,
  { attachedIds, onSelect }: ContextPaletteGroupsInput,
): CommandItem[] {
  return source.rows.map((row, index) => {
    const item = contextItemFromEntityRow(source.surface, row, undefined);
    const recordID = getClickyRowId(row);
    if (!item || !recordID) {
      const first = Object.values(row.cells).map(clickyNodeText).find(Boolean);
      return {
        id: `${source.key}:row:${index}`,
        label: first ?? "Unnamed record",
        disabled: true,
        trailing: badge("No ID"),
      };
    }
    return commandItem(source, item.id, item, recordID, attachedIds, () =>
      onSelect({ kind: "surface", sourceKey: source.key, row }),
    );
  });
}

function extraItems(
  source: Extract<ContextPaletteSource, { kind: "extra" }>,
  { attachedIds, onSelect }: ContextPaletteGroupsInput,
): CommandItem[] {
  return source.items.map((item) =>
    commandItem(source, `${source.key}:${item.id}`, item, item.id, attachedIds, () =>
      onSelect({ kind: "extra", sourceKey: source.key, item }),
    ),
  );
}

/**
 * Maps the fetched source results to palette groups: one group per source, in
 * source order, matched client-side where the source has no server search. The
 * palette runs with `filter={false}`, so matching, status rows (loading and
 * error) and the browse row are all decided here.
 */
export function contextPaletteGroups(input: ContextPaletteGroupsInput): CommandGroup[] {
  const { sources, query, limit, onBrowse, onWiden } = input;
  const groups: CommandGroup[] = [];

  for (const source of sources) {
    const id = `source:${source.key}`;
    let rows = source.kind === "surface" ? surfaceRowItems(source, input) : extraItems(source, input);
    if (source.match === "client" && query.trim()) {
      rows = filterCommandGroups([{ id, items: rows }], query, defaultCommandFilter)[0]?.items ?? [];
    }

    // An error leads so it is never pushed past the limit; "loading" trails so
    // rows kept from the previous query do not shift under the cursor.
    const failed: CommandItem[] = source.error
      ? [
          {
            id: `${id}:error`,
            label: `${source.label} failed to load: ${source.error}`,
            disabled: true,
          },
        ]
      : [];
    const loading: CommandItem[] = source.loading
      ? [{ id: `${id}:loading`, label: `Loading ${source.label}…`, disabled: true }]
      : [];
    const widen: CommandItem[] =
      source.widen && onWiden
        ? [{ id: `${id}:widen`, label: source.widen, onSelect: () => onWiden(source.key) }]
        : [];
    const browse: CommandItem[] =
      source.browse
        ? [
            {
              id: `${id}:browse`,
              label: `Browse ${source.label} table…`,
              icon: UiTable,
              onSelect: () => onBrowse(source.key),
            },
          ]
        : [];

    const items = [...failed, ...rows, ...loading, ...widen, ...browse];
    if (items.length === 0) continue;
    groups.push({
      id,
      heading: source.label,
      items,
      ...(limit !== undefined ? { limit } : {}),
    });
  }
  return groups;
}

type ContextScope = { key: string; label: string };

/**
 * Reads a `<scope>:` prefix off the typed query. The scope matches a source key
 * or label exactly (case-insensitive), else a label prefix when exactly one
 * label starts with it — `a:` stays plain text when "Accounts" and "Alerts"
 * both fit. Returns undefined when the query carries no scope.
 */
export function parseContextScope(
  query: string,
  scopes: ContextScope[],
): { scopeKey: string; query: string } | undefined {
  const colon = query.indexOf(":");
  if (colon <= 0) return undefined;
  const prefix = query.slice(0, colon).trim().toLowerCase();
  if (!prefix) return undefined;

  const exact = scopes.find(
    (scope) => scope.key.toLowerCase() === prefix || scope.label.toLowerCase() === prefix,
  );
  const byPrefix = scopes.filter((scope) => scope.label.toLowerCase().startsWith(prefix));
  const match = exact ?? (byPrefix.length === 1 ? byPrefix[0] : undefined);
  return match ? { scopeKey: match.key, query: query.slice(colon + 1).trimStart() } : undefined;
}

/** Next scope in the All, ...keys ring; wraps at both ends. */
export function cycleContextScope(keys: string[], current: string, direction: 1 | -1): string {
  const ring = [ALL_CONTEXT_SCOPE, ...keys];
  const index = Math.max(ring.indexOf(current), 0);
  return ring[(index + direction + ring.length) % ring.length] ?? ALL_CONTEXT_SCOPE;
}
