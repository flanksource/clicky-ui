import { useCallback, useMemo, useState, type ReactNode } from "react";
import type { ClickyRow } from "../data/Clicky";
import type { StaticIconComponent } from "../data/Icon";
import type { ChatContextItem } from "../data/ai/context";
import { Button } from "../components/button";
import { Icon } from "../data/Icon";
import { UiAdd, UiTable } from "../icons";
import { packParameterValues, type ParameterValues } from "./formMetadata";
import {
  filterOperationsBySurface,
  findSurfaceDetailOperation,
  findSurfaceListOperation,
  getClickySurfaces,
  getOperationClickyMeta,
} from "./clickyMetadata";
import { OperationEntityPicker } from "./OperationEntityPicker";
import { getClickyRowId } from "./rowNavigation";
import { resolveSurfaceIcon } from "./surfaceIconMap";
import type {
  ClickySurface,
  ExecutionResponse,
  ResolvedOperation,
} from "./types";
import { useOperations, type OperationsApiClient } from "./useOperations";
import {
  clickyRowRecord,
  contextItemFromEntityRow,
  entityContextItemID,
  type EntityContextExtraSource,
} from "./OperationEntityContextPicker.model";
import {
  OperationEntityContextPalette,
  type ContextPaletteSurface,
} from "./OperationEntityContextPalette";
import type { EntityContextCacheResource } from "./OperationEntityContextCache";

export type EntityContextSurfaceFilter = (
  surface: ClickySurface,
  listOperation: ResolvedOperation,
) => boolean;

export type EntityContextSurfaceText = (
  surface: ClickySurface,
  listOperation: ResolvedOperation,
) => string;

export type EntityContextSurfaceIcon = (
  surface: ClickySurface,
  listOperation: ResolvedOperation,
) => string | StaticIconComponent | undefined;

export type EntityContextSurfaceColor = (
  surface: ClickySurface,
  listOperation: ResolvedOperation,
) => string | undefined;

export type EntityContextGroupIcon = (
  group: string,
) => string | StaticIconComponent | undefined;

export type EntityContextGroupColor = (group: string) => string | undefined;

// EntityContextSurfaceRenderContext is handed to a host-supplied surfaceRenderer
// so it can replace the picker dialog for selected surfaces, the way
// ResultRenderer replaces a result surface. The generic dialog lists whatever
// the entity's list operation returns, which is the right default and the wrong
// answer for a surface the host already browses with a purpose-built UI — a
// document tree, a map, a calendar. `defaultView` is the standard dialog;
// return it unchanged to keep it.
//
// The whole dialog is replaced rather than only its body: a replacement that
// owns selection has to own the confirm button too, or the footer would count
// rows the host is no longer tracking.
export type EntityContextSurfaceRenderContext = {
  surface: ClickySurface;
  listOperation: ResolvedOperation;
  detailOperation?: ResolvedOperation;
  /** Already-attached items, so a replacement can disable them. */
  items: ChatContextItem[];
  onAdd: (item: ChatContextItem) => void;
  onAddMany: (items: ChatContextItem[]) => void;
  /** True while this surface is the one chosen with the palette's browse row. */
  open: boolean;
  close: () => void;
  defaultView: ReactNode;
};

export type EntityContextSurfaceRenderer = (
  ctx: EntityContextSurfaceRenderContext,
) => ReactNode;

export type OperationEntityContextPickerProps = {
  client: OperationsApiClient;
  items: ChatContextItem[];
  onAdd: (item: ChatContextItem) => void;
  onAddMany?: (items: ChatContextItem[]) => void;
  surfaceFilter?: EntityContextSurfaceFilter;
  surfaceLabel?: EntityContextSurfaceText;
  surfaceGroup?: EntityContextSurfaceText;
  surfaceIcon?: EntityContextSurfaceIcon;
  surfaceColor?: EntityContextSurfaceColor;
  /** Icon for surfaces in a group that supply no icon of their own. */
  surfaceGroupIcon?: EntityContextGroupIcon;
  /** Icon colour for surfaces in a group that supply no colour of their own. */
  surfaceGroupColor?: EntityContextGroupColor;
  /**
   * Replaces the "Browse <label> table…" dialog for surfaces the host browses
   * its own way. The palette's search rows always attach through `onAdd`.
   */
  surfaceRenderer?: EntityContextSurfaceRenderer;
  /**
   * Host-supplied sources beside the entity surfaces (pull requests, say). Each
   * is queried with the current query; its items are attached as returned.
   */
  extraSources?: EntityContextExtraSource[];
  /**
   * Surfaces the palette searches through a clicky cache resource instead of
   * their list operation, keyed by surface key: the search reaches every cached
   * row, and a picked row attaches without a detail call.
   */
  cacheResources?: Record<string, EntityContextCacheResource>;
  triggerLabel?: string;
};

const NO_EXTRA_SOURCES: EntityContextExtraSource[] = [];

const plural = (count: number) => (count === 1 ? "" : "s");

export function OperationEntityContextPicker({
  client,
  items,
  onAdd,
  onAddMany,
  surfaceFilter,
  surfaceLabel,
  surfaceGroup,
  surfaceIcon,
  surfaceColor,
  surfaceGroupIcon,
  surfaceGroupColor,
  surfaceRenderer,
  extraSources = NO_EXTRA_SOURCES,
  cacheResources,
  triggerLabel = "Add context",
}: OperationEntityContextPickerProps) {
  const { operations, spec } = useOperations(client);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [browseOpen, setBrowseOpen] = useState(false);
  const [browseKey, setBrowseKey] = useState("");

  const surfaces = useMemo<ContextPaletteSurface[]>(() => {
    return getClickySurfaces(spec)
      .flatMap((surface): ContextPaletteSurface[] => {
        const surfaceOperations = filterOperationsBySurface(
          operations,
          surface.key,
        );
        const listOperation = findSurfaceListOperation(
          surfaceOperations,
          surface.key,
        );
        if (!listOperation || listOperation.method.toUpperCase() !== "GET")
          return [];
        if (surfaceFilter && !surfaceFilter(surface, listOperation)) return [];
        const detailOperation = findSurfaceDetailOperation(
          surfaceOperations,
          surface.key,
        );
        const group =
          surfaceGroup?.(surface, listOperation) ?? surface.parent;
        const color =
          surfaceColor?.(surface, listOperation) ??
          (group ? surfaceGroupColor?.(group) : undefined);
        return [
          {
            surface,
            listOperation,
            ...(detailOperation ? { detailOperation } : {}),
            label: surfaceLabel?.(surface, listOperation) ?? surface.title,
            icon:
              surfaceIcon?.(surface, listOperation) ??
              resolveSurfaceIcon(surface.icon) ??
              (group ? surfaceGroupIcon?.(group) : undefined) ??
              UiTable,
            ...(color ? { color } : {}),
            ...(group ? { group } : {}),
          },
        ];
      })
      .sort(
        (left, right) =>
          (left.group ?? "").localeCompare(right.group ?? "") ||
          left.surface.title.localeCompare(right.surface.title),
      );
  }, [
    operations,
    spec,
    surfaceColor,
    surfaceFilter,
    surfaceGroup,
    surfaceGroupColor,
    surfaceGroupIcon,
    surfaceIcon,
    surfaceLabel,
  ]);

  const browsed = surfaces.find((entry) => entry.surface.key === browseKey);
  const existingIDs = useMemo(
    () => new Set(items.map((item) => item.id)),
    [items],
  );

  const hydrateRow = useCallback(
    async (
      selected: ContextPaletteSurface,
      row: ClickyRow,
      listFilters: ParameterValues,
    ) => {
      const recordID = getClickyRowId(row);
      if (!recordID) {
        throw new Error("This row does not expose a stable record ID.");
      }
      const contextID = entityContextItemID(selected.surface.key, recordID);
      if (existingIDs.has(contextID)) {
        throw new Error("This record is already attached.");
      }

      let record: unknown = clickyRowRecord(row);
      if (selected.detailOperation) {
        const detailMeta = getOperationClickyMeta(selected.detailOperation);
        const idParam =
          detailMeta?.idParam ??
          selected.detailOperation.operation.parameters?.find(
            (parameter) => parameter.in === "path",
          )?.name ??
          "id";
        const detailParameterNames = new Set(
          selected.detailOperation.operation.parameters?.map(
            (parameter) => parameter.name,
          ) ?? [],
        );
        // The list's own scope (a database, an environment) rides along to the
        // detail call wherever the detail operation accepts the same parameter.
        const packedFilters = packParameterValues(
          listFilters,
          selected.listOperation.operation.parameters ?? [],
        );
        const detailParams = Object.fromEntries(
          Object.entries(packedFilters).filter(([key]) =>
            detailParameterNames.has(key),
          ),
        );
        detailParams[idParam] = recordID;
        const response = await client.executeCommand(
          selected.detailOperation.path,
          selected.detailOperation.method,
          detailParams,
          { Accept: "application/json" },
        );
        record = response.parsed ?? parseResponseJSON(response) ?? record;
      }

      const contextItem = contextItemFromEntityRow(
        selected.surface,
        row,
        record,
      );
      if (!contextItem)
        throw new Error("This row does not expose a stable record ID.");
      return contextItem;
    },
    [client, existingIDs],
  );

  const attachSurfaceRow = useCallback(
    async (entry: ContextPaletteSurface, row: ClickyRow) =>
      onAdd(await hydrateRow(entry, row, {})),
    [hydrateRow, onAdd],
  );

  // Adds every record that hydrates, then rejects with the failures so the
  // picker keeps the dialog open and shows them.
  const attachRows = useCallback(
    async (
      entry: ContextPaletteSurface,
      rows: ClickyRow[],
      listFilters: ParameterValues,
    ) => {
      const results = await Promise.allSettled(
        rows.map((row) => hydrateRow(entry, row, listFilters)),
      );
      const added = results.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      const failures = results.flatMap((result) =>
        result.status === "rejected" ? [result.reason] : [],
      );
      if (added.length > 0) {
        if (onAddMany) onAddMany(added);
        else added.forEach(onAdd);
      }
      if (failures.length > 0) {
        const first = failures[0];
        throw new Error(
          `${failures.length} record${plural(failures.length)} could not be attached: ${first instanceof Error ? first.message : String(first)}`,
        );
      }
    },
    [hydrateRow, onAdd, onAddMany],
  );

  const browse = useCallback((surfaceKey: string) => {
    setBrowseKey(surfaceKey);
    setBrowseOpen(true);
    setPaletteOpen(false);
  }, []);

  const trigger = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-haspopup="dialog"
      aria-expanded={paletteOpen}
      onClick={() => setPaletteOpen(true)}
    >
      <Icon icon={UiAdd} />
      {triggerLabel}
    </Button>
  );
  const palette = (
    <OperationEntityContextPalette
      client={client}
      open={paletteOpen}
      onOpenChange={setPaletteOpen}
      surfaces={surfaces}
      extraSources={extraSources}
      {...(cacheResources ? { cacheResources } : {})}
      attachedIds={existingIDs}
      attachSurfaceRow={attachSurfaceRow}
      attachItem={onAdd}
      onBrowse={browse}
    />
  );

  if (!browsed) {
    return (
      <>
        {trigger}
        {palette}
      </>
    );
  }

  const browsedKey = browsed.surface.key;
  const defaultDialog = (
    <OperationEntityPicker
      open={browseOpen}
      onClose={() => setBrowseOpen(false)}
      title={`Add ${browsed.label} context`}
      client={client}
      surfaceKey={browsedKey}
      mode="multi"
      onSelect={(_ids, rows, { filters }) =>
        attachRows(browsed, rows, filters)
      }
      unavailableRows={{
        isUnavailable: (row) => {
          const id = getClickyRowId(row);
          return !!id && existingIDs.has(entityContextItemID(browsedKey, id));
        },
        label: "Attached",
        columnLabel: "Context",
      }}
      selectLabel={({ count, pending }) =>
        pending
          ? "Adding…"
          : count > 0
            ? `Add ${count} record${plural(count)}`
            : "Add records"
      }
      note={
        items.length ? (
          <p className="text-xs text-muted-foreground">
            {items.length} context {items.length === 1 ? "record" : "records"}{" "}
            attached. Attached rows are disabled.
          </p>
        ) : null
      }
    />
  );

  return (
    <>
      {trigger}
      {palette}
      {surfaceRenderer
        ? surfaceRenderer({
            surface: browsed.surface,
            listOperation: browsed.listOperation,
            ...(browsed.detailOperation
              ? { detailOperation: browsed.detailOperation }
              : {}),
            items,
            onAdd,
            onAddMany: (added) =>
              onAddMany ? onAddMany(added) : added.forEach(onAdd),
            open: browseOpen,
            close: () => setBrowseOpen(false),
            defaultView: defaultDialog,
          })
        : defaultDialog}
    </>
  );
}

function parseResponseJSON(response: ExecutionResponse): unknown {
  const text = response.stdout || response.output || "";
  if (!text.trim()) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
