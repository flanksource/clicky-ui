import { Button } from "../components/button";
import type { ColumnLayout, RecordedStream } from "./useRecordedStream";
import type { ReactNode } from "react";
import type {
  ClickyCommandRuntime,
  ClickyRow,
  ClickyRowDetailRenderer,
  ClickyCellRenderers,
  ClickyRowCardRenderer,
  ClickyRowDetailTitle,
} from "../data/Clicky";
import type { ModalSize } from "../overlay/Modal";
import { EndpointList, type RenderLink } from "./EndpointList";
import { OperationCatalogActions } from "./OperationCatalogActions";
import { OperationsApiClientError } from "./apiClient";
import { renderOperationError } from "./operationErrorDiagnostics";
import {
  OperationResultView,
  type ResultRenderer,
} from "./OperationResultView";
import { type FormActionsRenderer } from "./SchemaActionForm";
import type { FilterExtension } from "../components/filter-bar-utils";
import type {
  PreExtension,
  PostExtension,
} from "../components/json-schema-form-types";
import { type DomainDefinition, type ResolvedOperation } from "./types";
import type { OperationsApiClient } from "./useOperations";
import { getClickyRowId } from "./rowNavigation";
import { OperationCatalogFollowStatus } from "./OperationCatalogFollowStatus";
import type { OperationCatalogFollowOption } from "./useOperationCatalogFollow";
import type { OperationCatalogRowSelection } from "./operationCatalogRowSelection";
import { useCatalogData, type CatalogData } from "./useCatalogData";

export type OperationCatalogProps = {
  definition: DomainDefinition;
  entities: string[];
  client: OperationsApiClient;
  renderLink: RenderLink;
  // Override to return all operations (e.g. for an "API explorer" domain
  // that shouldn't be filtered by entity tags).
  allOperations?: boolean;
  surfaceKey?: string;
  // Domain-specific filter decorators (e.g. stamp an entity icon by filter
  // name). Composed in array order; mirrors JsonSchemaForm's `pre`.
  filterPre?: FilterExtension[];
  getCommandHref?: (operationId: string, op: ResolvedOperation) => string;
  renderError?: (err: unknown, title: string) => ReactNode;
  commandRuntime?: ClickyCommandRuntime;
  // Custom JsonSchemaForm field extensions forwarded to the create/edit form.
  formPre?: PreExtension[];
  formPost?: PostExtension[];
  // Optional extra footer actions for the create/edit form (e.g. a connection
  // "Test" button).
  formActions?: FormActionsRenderer;
  actionLabels?: Record<string, string>;
  // Optional host override for the result surface, keyed off the current surface.
  // Receives the default OperationResultView so non-overridden surfaces render
  // unchanged.
  resultRenderer?: ResultRenderer;
  /**
   * Portal target for the collection action bar (Create, bulk actions). When
   * set, the bar renders into this element — typically an app shell's
   * `bodyActions` slot — instead of inline under the catalog header.
   *
   * A portal rather than a render-prop because the bar owns its own dialog
   * state and closes over the catalog's live filters and list query; moving the
   * element would sever both. Falls back to inline rendering when null, so
   * existing consumers are unaffected.
   */
  actionsContainer?: Element | null;
  getRowDetailHref?: (id: string) => string | undefined;
  actionInitialValues?: Record<string, Record<string, string>>;
  /** Plural noun used by the cross-page selection notice. */
  selectionNoun?: string;
  /**
   * Parameter values pinned by the host — sent on every list request, every
   * filter lookup (both `client.lookupFilters` and per-filter type-ahead),
   * every export/download URL, and every action on all matching rows. Never rendered as an editable filter chip or
   * form field, and never round-tripped through the URL: the host, not the
   * reader, owns them (e.g. the `stream` a trace-results panel is scoped to).
   */
  lockedValues?: Record<string, string>;
  /**
   * Editable seed values for filters the URL has no value for yet — e.g. a
   * database filter that should start at the host's current environment but
   * stay changeable. Applied per-key only when the URL is silent on that key
   * (a URL value always wins), still rendered as an ordinary editable filter
   * field, and never sent as a locked value or written back to the URL as
   * anything other than the resulting filter edit. Unlike `lockedValues`,
   * these seed the FilterBar's own state, not an overlay on top of it.
   */
  initialValues?: Record<string, string>;
  /**
   * Controls whether list filters/pagination/sort read and write the URL.
   * Omit for today's behaviour: unprefixed query params. `false` neither
   * reads nor writes the URL — for a catalog embedded where the host owns the
   * whole URL. `{ prefix }` reads and writes only `<prefix>.<name>` keys, so
   * the catalog can live inside a host route with its own `?step=`/`?tab=`
   * params without colliding.
   */
  urlState?: false | { prefix: string };
  /** Omit to infer cursor walking automatically; set when a host requires a specific paging presentation. */
  paginationMode?: "paged" | "infinite";
  /** Poll the current server page while it can change, in milliseconds. */
  refreshIntervalMs?: number;
  /** Column names retained in raw rows for detail rendering but omitted from the table. */
  hiddenColumns?: string[];
  /**
   * Host row-detail configuration for the result table. `render` receives raw
   * row values keyed by column name, including columns hidden from `columns`
   * — see `ClickyRowDetailRenderer`. Never disturbs server paging, filters,
   * sort or export.
   */
  rowDetail?: {
    render: ClickyRowDetailRenderer;
    /** How the detail is surfaced when a row is clicked. Defaults to "row". */
    style?: "row" | "dialog";
    /** Dialog size when `style` is "dialog". Defaults to DataTable's "lg". */
    dialogSize?: ModalSize;
    /** Dialog title when `style` is "dialog", given the same raw row values as `render`. */
    title?: ClickyRowDetailTitle;
    footer?: ClickyRowDetailTitle;
  };
  /** Override selected result table cells using raw server values. */
  cellRenderers?: ClickyCellRenderers;
  /** Render each list result as a card from its raw row values. */
  rowCard?: ClickyRowCardRenderer;
  /**
   * Follows the surface's list results live over the commons-db sessions SSE
   * API instead of polling: rows the server has appended since the last
   * fetch appear in the table without a refetch. Requires the list
   * operation to advertise a session-start operation (`POST
   * <listPath>/sessions`) in the loaded OpenAPI document — when it does not,
   * the catalog fails loudly with an explicit error naming the surface
   * rather than silently rendering as if `follow` had never been set.
   *
   * The session opens with the same locked values and active filters the
   * list request itself sends, and restarts whenever either changes.
   * Append mode overlays `params` on the active filters for the subscription
   * only. For example, `{ mode: "append", params: { afterSeq: "100" } }`
   * keeps earlier events available through the list's cursor.
   * Pass `{ maxRows }` to size the in-memory live buffer (default 5,000 —
   * see `useLogTail`); older rows are evicted and counted as `dropped`.
   */
  follow?: OperationCatalogFollowOption;
  recordedStream?: RecordedStream;
  columnLayout?: ColumnLayout;
  /**
   * Turns the catalog into a picker: every row gets a checkbox, a row click
   * toggles it instead of opening the detail page, and the surface's action
   * bar (create and bulk actions) is not rendered — the host owns the
   * selection and what happens to it. Requires a list operation.
   */
  rowSelection?: OperationCatalogRowSelection;
};

const defaultCommandHref = (operationId: string) => `/commands/${operationId}`;

export function OperationCatalog(props: OperationCatalogProps) {
  const {
    definition,
    rowSelection,
    surfaceKey,
    renderLink,
    getCommandHref = defaultCommandHref,
    recordedStream,
  } = props;
  const data = useCatalogData(props);
  const { listEndpoint, list, isLoading, append, presentation, domainOps } =
    data;
  const showTable = !!listEndpoint;
  if (rowSelection && !isLoading && !showTable) {
    throw new Error(
      `OperationCatalog rowSelection needs a list operation, but surface "${surfaceKey ?? definition.title}" has none`
    );
  }
  if (isLoading || (showTable && list.isPending && list.response == null)) {
    return (
      // Without the filters: the table that replaces this one is a different
      // element, and would drop whatever had been typed into them.
      <OperationResultView
        response={null}
        loading
        loadingMessage={`Loading ${definition.title}…`}
        className="mt-0 h-full min-h-0 flex-1"
      />
    );
  }

  return (
    <div
      onScrollCapture={
        recordedStream && append ? presentation.scroll : undefined
      }
      className="flex h-full min-h-0 flex-1 flex-col gap-2"
      data-slot="operation-catalog"
    >
      {/* No title/description here by design: page headers and breadcrumbs are
          the host's to define (e.g. an app shell's bodyHeader), so the catalog
          never invents chrome the consumer would have to fight or duplicate. */}
      {!rowSelection && <CatalogActions catalog={props} data={data} />}
      {showTable ? (
        <CatalogResults catalog={props} data={data} />
      ) : (
        <EndpointList
          operations={domainOps}
          definition={definition}
          renderLink={renderLink}
          getCommandHref={getCommandHref}
        />
      )}
    </div>
  );
}

type SectionProps = { catalog: OperationCatalogProps; data: CatalogData };

function CatalogActions({ catalog, data }: SectionProps) {
  const {
    client,
    actionsContainer,
    actionInitialValues,
    commandRuntime,
    formPre,
    formPost,
    formActions,
    actionLabels,
  } = catalog;
  const {
    collectionActionOps,
    selectionActionOps,
    state,
    listParameters,
    list,
    dataTablePagination,
  } = data;
  const { selection, setSelection, effectiveFilters, membershipFilterParameterNames } =
    state;
  const selectedScopeId = selection?.scopeId;
  return (
    <OperationCatalogActions
      actions={collectionActionOps}
      selectionActions={selectionActionOps}
      filters={effectiveFilters}
      filterParameterNames={listParameters.map((parameter) => parameter.name)}
      membershipFilterParameterNames={membershipFilterParameterNames}
      selectedRowIds={selection?.ids ?? []}
      selectedRows={selection?.rows ?? []}
      {...(selectedScopeId && dataTablePagination?.total != null
        ? {
            selectedScope: {
              id: selectedScopeId,
              total: dataTablePagination.total,
            },
          }
        : {})}
      clearSelection={() => setSelection(undefined)}
      onExecuted={() => list.refetch()}
      {...(actionsContainer ? { actionsContainer } : {})}
      {...(actionInitialValues
        ? { initialValuesByAction: actionInitialValues }
        : {})}
      {...(commandRuntime ? { commandRuntime } : {})}
      {...(formPre ? { formPre } : {})}
      {...(formPost ? { formPost } : {})}
      {...(formActions ? { formActions } : {})}
      {...(actionLabels ? { actionLabels } : {})}
      client={client}
    />
  );
}

function RecordedControls({ presentation }: Pick<CatalogData, "presentation">) {
  return (
    <div className="flex shrink-0 items-center gap-2 text-xs">
      <Button
        size="sm"
        variant="outline"
        onClick={presentation.paused ? presentation.reveal : presentation.pause}
      >
        {presentation.paused ? "Resume" : "Pause"}
      </Button>
      {presentation.pending > 0 && (
        <Button size="sm" onClick={presentation.reveal}>
          {presentation.pending.toLocaleString()} new{" "}
          {presentation.pending === 1 ? "event" : "events"}
        </Button>
      )}
      {presentation.paused && <span>Display paused · capture continues</span>}
    </div>
  );
}

function CatalogResults({ catalog, data }: SectionProps) {
  const {
    definition,
    surfaceKey,
    recordedStream,
    renderError = renderOperationError,
  } = catalog;
  const {
    listEndpoint,
    followMissing,
    append,
    presentation,
    followEnabled,
    sessionOperation,
    followStreamError,
    tail,
    reconcileFollow,
    followMerge,
  } = data;
  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      data-slot="operation-catalog-results"
    >
      {followMissing ? (
        renderError(
          new Error(
            `Surface "${surfaceKey ?? definition.title}" set follow, but ${listEndpoint?.path} advertises no session to follow (expected POST ${listEndpoint?.path}/sessions)`
          ),
          "Live follow is not available"
        )
      ) : (
        <>
          {recordedStream && append && (
            <RecordedControls presentation={presentation} />
          )}
          {followEnabled &&
            sessionOperation &&
            (!recordedStream || followStreamError) && (
              <OperationCatalogFollowStatus
                status={tail.status}
                error={followStreamError}
                droppedRows={reconcileFollow ? 0 : tail.droppedRows}
                addedCount={followMerge?.addedCount ?? 0}
                className="mb-2"
              />
            )}
          <CatalogTable catalog={catalog} data={data} />
        </>
      )}
    </div>
  );
}

function catalogError(
  { list, listEndpoint }: CatalogData,
  renderError: OperationCatalogProps["renderError"] = renderOperationError
) {
  let listError: unknown;
  if (!list.isFetching) {
    if (list.isError) {
      listError = list.error;
    } else if (list.response?.success === false) {
      listError = new OperationsApiClientError(
        list.response.error ||
          list.response.message ||
          list.response.stderr ||
          `Command failed with exit code ${list.response.exit_code}`,
        {
          method: listEndpoint?.method,
          url: list.response.requestUrl,
          responseBody: list.response.stdout,
          responseData: list.response.parsed,
          responseHeaders: list.response.responseHeaders,
        }
      );
    }
  }
  return listError !== undefined
    ? renderError(listError, `Failed to load ${listEndpoint?.path ?? ""}`)
    : undefined;
}

function tableSelection(
  {
    pickerSelection,
    selectionActionOps,
    state,
    dataTablePagination,
  }: CatalogData,
  { definition, selectionNoun }: OperationCatalogProps
) {
  if (pickerSelection) return pickerSelection;
  if (!selectionActionOps.length) return undefined;
  const { selection, setSelection } = state;
  const selectedScopeId = selection?.scopeId;
  return {
    selectedRowIds: selection?.ids ?? [],
    onSelectionChange: (ids: string[], rows: ClickyRow[]) =>
      setSelection({ ids, rows }),
    ...(dataTablePagination?.total != null &&
    dataTablePagination.totalRelation === "eq"
      ? {
          selectAllPages: {
            ...(selectedScopeId ? { selectedScopeId } : {}),
            noun: selectionNoun ?? definition.title.toLocaleLowerCase(),
            scopes: [
              {
                id: "all-matching",
                total: dataTablePagination.total,
                onSelectAll: () =>
                  setSelection({
                    ids: selection?.ids ?? [],
                    rows: selection?.rows ?? [],
                    scopeId: "all-matching",
                  }),
              },
            ],
          },
        }
      : {}),
    getRowId: (row: ClickyRow) => {
      const id = getClickyRowId(row);
      if (!id) {
        throw new Error("Clicky bulk action row is missing an _id or id cell");
      }
      return id;
    },
    isRowSelectable: (row: ClickyRow) => getClickyRowId(row) != null,
  };
}

function sharedResultProps(
  { rowDetail, rowCard }: OperationCatalogProps,
  { filterBarConfig, download }: CatalogData
) {
  const renderRowDetail = rowDetail?.render;
  const rowDetailStyle = rowDetail?.style;
  const rowDetailDialogSize = rowDetail?.dialogSize;
  const rowDetailTitle = rowDetail?.title;
  const rowDetailFooter = rowDetail?.footer;
  return {
    ...(filterBarConfig.sort ? { sort: filterBarConfig.sort } : {}),
    ...(download ? { download } : {}),
    ...(renderRowDetail ? { renderRowDetail } : {}),
    ...(rowCard ? { renderRowCard: rowCard } : {}),
    ...(rowDetailStyle ? { detailStyle: rowDetailStyle } : {}),
    ...(rowDetailDialogSize ? { detailDialogSize: rowDetailDialogSize } : {}),
    ...(rowDetailTitle ? { detailDialogTitle: rowDetailTitle } : {}),
    ...(rowDetailFooter ? { detailDialogFooter: rowDetailFooter } : {}),
  };
}

function tableNavigation(
  { pickerSelection, detailOperation }: CatalogData,
  { getRowDetailHref }: OperationCatalogProps
) {
  if (pickerSelection) return { detailOperation: undefined };
  return { detailOperation, ...(getRowDetailHref ? { getRowDetailHref } : {}) };
}

function CatalogTable({ catalog, data }: SectionProps) {
  const {
    definition,
    hiddenColumns,
    commandRuntime,
    cellRenderers,
    resultRenderer,
    surfaceKey,
  } = catalog;
  const {
    mergedTableResponse,
    list,
    resultFilterConfig,
    resultsPagination,
    historyPages,
    walkProps,
    dataTablePagination,
  } = data;
  const tableError = catalogError(data, catalog.renderError);
  const rowSelection = tableSelection(data, catalog);
  const shared = sharedResultProps(catalog, data);
  const defaultView = (
    <OperationResultView
      response={mergedTableResponse}
      loading={list.isFetching}
      loadingMessage={`Loading ${definition.title} results…`}
      emptyMessage="No records returned"
      ariaLabel={`${definition.title} results`}
      className="mt-0 h-full min-h-0 flex-1"
      {...tableNavigation(data, catalog)}
      {...(hiddenColumns ? { hiddenColumns } : {})}
      {...(rowSelection ? { rowSelection } : {})}
      filterConfig={resultFilterConfig}
      {...(tableError ? { error: tableError } : {})}
      {...(commandRuntime ? { commandRuntime } : {})}
      {...(resultsPagination ? { pagination: resultsPagination } : {})}
      {...shared}
      {...(cellRenderers ? { cellRenderers } : {})}
      {...(historyPages && list.infinite
        ? { infinite: list.infinite }
        : walkProps)}
    />
  );
  return resultRenderer
    ? resultRenderer({
        response: list.response,
        loading: list.isFetching,
        defaultView,
        filterConfig: resultFilterConfig,
        // Replacement renderers own pagination and the download menu.
        ...(dataTablePagination ? { pagination: dataTablePagination } : {}),
        ...shared,
        ...(surfaceKey ? { surfaceKey } : {}),
        ...walkProps,
      })
    : defaultView;
}
