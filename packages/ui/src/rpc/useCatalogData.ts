import {
  useRecordedWindow,
  useRecordedPresentation,
  loadedRows,
  layoutColumns,
} from "./useRecordedStream";
import { useEffect, useMemo, useRef } from "react";
import { useOperationPages } from "./useOperationPages";
import { mergeExecutionPages } from "./executionPages";
import type { ClickyDownloadOptions, ClickyRemoteFormat } from "../data/Clicky";
import type { ExecutionResponse } from "./types";
import { dataTablePaginationFromForm } from "./formMetadata";
import { useCursorStaleRecovery } from "./cursorStale";
import {
  useCatalogOperations,
  useCatalogFilters,
  type CatalogOperations,
} from "./useCatalogFilters";
import {
  mergeFollowRowsIntoResponse,
  partitionFollowRows,
} from "./operationCatalogFollow";
import { useOperationCatalogFollow } from "./useOperationCatalogFollow";
import type { LogTailError } from "../hooks/use-log-tail";
import {
  markUnavailableRows,
  pickerTableRowSelection,
} from "./operationCatalogRowSelection";
import type { OperationCatalogProps } from "./OperationCatalog";

function useCatalogPages(
  {
    client,
    follow,
    recordedStream,
    paginationMode,
    refreshIntervalMs,
  }: OperationCatalogProps,
  { operations, listEndpoint, listParameters, state }: CatalogOperations
) {
  const { filters, setFilters, effectiveFilters, requestParameters } = state;
  const recorded = useRecordedWindow(
    recordedStream,
    effectiveFilters,
    !!follow
  );
  const list = useOperationPages({
    client,
    endpoint: listEndpoint,
    parameters: requestParameters,
    filters: recorded.filters,
    ...(recordedStream ? { generation: recordedStream.generation } : {}),
    ...(paginationMode ? { paginationMode } : {}),
    ...(refreshIntervalMs !== undefined ? { refreshIntervalMs } : {}),
  });

  const { followEnabled, sessionOperation, followMissing, tail } =
    useOperationCatalogFollow({
      follow:
        recordedStream &&
        follow &&
        !(typeof follow === "object" && follow.mode === "reconcile")
          ? {
              ...(typeof follow === "object" ? follow : {}),
              mode: "append",
              params: {
                ...(typeof follow === "object" ? follow.params : {}),
                afterSeq: String(recorded.through),
              },
            }
          : follow,
      operations,
      listEndpoint,
      listParameters: requestParameters,
      effectiveFilters,
      showTable: !!listEndpoint,
    });
  const reconcileFollow =
    typeof follow === "object" && follow?.mode === "reconcile";
  const refetchList = useRef(list.refetch);
  const onReconcile = useRef(reconcileFollow ? follow.onReconcile : undefined);
  useEffect(() => {
    refetchList.current = list.refetch;
    onReconcile.current = reconcileFollow ? follow.onReconcile : undefined;
  }, [follow, reconcileFollow, list.refetch]);
  useEffect(() => {
    if (!reconcileFollow || tail.lastSequence === null) return;
    const sequence = tail.lastSequence;
    const timer = setTimeout(() => {
      refetchList.current();
      onReconcile.current?.(sequence);
    }, 250);
    return () => clearTimeout(timer);
  }, [reconcileFollow, tail.lastSequence]);

  useCursorStaleRecovery({
    error: list.error,
    parameters: listParameters,
    values: filters,
    setValues: setFilters,
  });

  return {
    list,
    recorded,
    tail,
    followEnabled,
    sessionOperation,
    followMissing,
    reconcileFollow,
  };
}

type CatalogPages = ReturnType<typeof useCatalogPages>;

function useFollowRows({
  tail,
  reconcileFollow,
  followEnabled,
  sessionOperation,
}: CatalogPages) {
  // The presented ClickyRow rides next to each raw follow row (see
  // LogTailEvent.clickyRow); a row-shaped event without one is a stream
  // contract violation for a tabular follow surface, never guessed at as
  // plain text, so it is surfaced as an error rather than merged.
  const followPartition = useMemo(
    () => partitionFollowRows(tail.rows, tail.clickyRows),
    [tail.rows, tail.clickyRows]
  );
  const followStreamError: LogTailError | null =
    tail.error ??
    (!reconcileFollow && followPartition.missingClickyRow
      ? {
          scope: "stream",
          message:
            "a follow event arrived without its presented row (clickyRow) — the profile stopped sending it",
        }
      : null);
  const append = followEnabled && !!sessionOperation && !reconcileFollow;
  return { followPartition, followStreamError, append };
}

function useCatalogPagination(
  { list }: CatalogPages,
  { filterBarConfig }: ReturnType<typeof useCatalogFilters>,
  addedCount: number
) {
  const dataTablePagination = useMemo(
    () =>
      dataTablePaginationFromForm(filterBarConfig.pagination, list.response),
    [filterBarConfig.pagination, list.response]
  );
  // The last fetch's total undercounts once live rows have been folded in
  // that it never saw — reported as a lower bound ("gte"), never restated as
  // an exact count nobody promised.
  const resultsPagination =
    addedCount > 0 && dataTablePagination
      ? {
          ...dataTablePagination,
          total: (dataTablePagination.total ?? 0) + addedCount,
          totalRelation: "gte" as const,
        }
      : dataTablePagination;
  return { dataTablePagination, resultsPagination };
}

function useCatalogPresentation(
  { recordedStream, columnLayout, rowSelection }: OperationCatalogProps,
  { state }: CatalogOperations,
  pages: CatalogPages,
  filters: ReturnType<typeof useCatalogFilters>
) {
  const { list, recorded, tail } = pages;
  const { followOrder } = filters;
  const { followPartition, followStreamError, append } = useFollowRows(pages);
  const { membershipFilterKey, effectiveFilters } = state;
  const pickerSelection = useMemo(
    () =>
      rowSelection
        ? pickerTableRowSelection(rowSelection, effectiveFilters)
        : undefined,
    [effectiveFilters, rowSelection]
  );

  const tableResponse = list.response?.success === false ? null : list.response;
  const historyPages =
    (append || recordedStream) && list.infinite ? list.pages : undefined;
  const history = useMemo(
    () =>
      layoutColumns(
        historyPages && tableResponse
          ? mergeExecutionPages(historyPages)
          : tableResponse,
        columnLayout
      ),
    [historyPages, tableResponse, columnLayout]
  );
  const presentation = useRecordedPresentation({
    key: JSON.stringify([
      membershipFilterKey,
      recordedStream?.generation,
      recorded.through,
      effectiveFilters.sort,
      effectiveFilters.order,
    ]),
    enabled: !!recordedStream && append,
    sorted:
      (!!effectiveFilters.sort && effectiveFilters.sort !== "timestamp") ||
      effectiveFilters.order === "asc",
    rows: followPartition.rows,
    raw: tail.rows,
    dropped: tail.droppedRows,
    through: recorded.through,
    reset: recorded.reset,
  });
  const arrivals = recordedStream ? presentation.visible : followPartition.rows;
  const followMerge = useMemo(
    () =>
      append
        ? mergeFollowRowsIntoResponse(history, arrivals, followOrder)
        : undefined,
    [append, history, arrivals, followOrder]
  );
  const unavailableRows = rowSelection?.unavailableRows;
  const markRows = (response: ExecutionResponse | null) =>
    response && unavailableRows
      ? markUnavailableRows(response, unavailableRows)
      : response;
  const mergedTableResponse = markRows(
    followMerge ? followMerge.response : history
  );
  const pagination = useCatalogPagination(
    pages,
    filters,
    followMerge?.addedCount ?? 0
  );
  const walkProps = list.infinite
    ? {
        pages: unavailableRows
          ? list.pages.map((page) => markUnavailableRows(page, unavailableRows))
          : list.pages,
        infinite: list.infinite,
      }
    : {};
  return {
    ...pagination,
    pickerSelection,
    followStreamError,
    append,
    historyPages,
    presentation,
    followMerge,
    mergedTableResponse,
    walkProps,
  };
}

export function useCatalogData(props: OperationCatalogProps) {
  const operations = useCatalogOperations(props);
  const pages = useCatalogPages(props, operations);
  const filters = useCatalogFilters(props, operations);
  const presentation = useCatalogPresentation(
    props,
    operations,
    pages,
    filters
  );
  const { definition, recordedStream } = props;
  const { listEndpoint } = operations;
  const { mergedTableResponse, presentation: recordedPresentation } =
    presentation;
  const exportOptions = useMemo<ClickyDownloadOptions | undefined>(() => {
    const meta = listEndpoint?.operation["x-clicky"]?.export;
    if (!meta) return undefined;
    return {
      label: definition.title,
      ...(meta.formats
        ? { formats: meta.formats as ClickyRemoteFormat[] }
        : {}),
      ...(meta.scopes ? { scopes: meta.scopes } : {}),
      ...(meta.allRowsMode ? { allRowsMode: meta.allRowsMode } : {}),
      ...(meta.formatMaxRows
        ? {
            formatMaxRows: meta.formatMaxRows as Partial<
              Record<ClickyRemoteFormat, number>
            >,
          }
        : {}),
    };
  }, [definition.title, listEndpoint]);

  const download = useMemo(() => {
    if (
      !exportOptions ||
      !recordedStream ||
      recordedPresentation.boundary === undefined
    )
      return exportOptions;
    return {
      ...exportOptions,
      recorded: {
        loaded: loadedRows(mergedTableResponse),
        through: recordedPresentation.boundary,
      },
    };
  }, [
    exportOptions,
    recordedStream,
    recordedPresentation.boundary,
    mergedTableResponse,
  ]);
  return { ...operations, ...pages, ...filters, ...presentation, download };
}
export type CatalogData = ReturnType<typeof useCatalogData>;
