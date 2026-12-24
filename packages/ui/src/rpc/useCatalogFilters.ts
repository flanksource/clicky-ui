import { useCallback, useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { filterOperationsByDomain } from "./classify";
import {
  filterOperationsBySurface,
  findSurfaceCollectionActions,
  findSurfaceDetailOperation,
  findSurfaceListOperation,
  getOperationClickyMeta,
} from "./clickyMetadata";
import type { CellFilterChange } from "../data/cells/CellFilterActions";
import type { OperationResultFilterConfig } from "./OperationResultView";
import { applyFilterExtensions } from "../components/filter-bar-utils";
import type { OpenAPIParameter, OperationLookupResponse } from "./types";
import { useOperations } from "./useOperations";
import {
  packLookupParameterValues,
  parametersToFormConfig,
  type ParameterFormOptions,
} from "./formMetadata";
import { cursorParameterName } from "./cursorStale";
import { useOperationFilterSearch } from "./operationFilterSearch";
import {
  parseMultiFilterValue,
  serializeMultiFilterValue,
} from "../data/data-table-filter-values";
import { useOperationCatalogFilterState } from "./operationCatalogFilterState";
import { followRowOrder } from "./operationCatalogFollow";
import { operationLookupQuery } from "./operationCatalogRowSelection";
import type { OperationCatalogProps } from "./OperationCatalog";

const EMPTY_LOCKED_VALUES: Record<string, string> = {};
const EMPTY_INITIAL_VALUES: Record<string, string> = {};
const EMPTY_PARAMETERS: OpenAPIParameter[] = [];

export function useCatalogOperations({
  client,
  surfaceKey,
  allOperations,
  entities,
  lockedValues = EMPTY_LOCKED_VALUES,
  initialValues = EMPTY_INITIAL_VALUES,
  urlState,
}: OperationCatalogProps) {
  const { operations, spec, isLoading } = useOperations(client);
  const filterShapes = spec?.components?.["x-clicky-filters"];

  const surfaceOps = useMemo(
    () => filterOperationsBySurface(operations, surfaceKey),
    [operations, surfaceKey]
  );
  const useSurfaceMetadata = surfaceOps.length > 0;

  const domainOps = useMemo(() => {
    if (useSurfaceMetadata) return surfaceOps;
    return allOperations
      ? operations
      : filterOperationsByDomain(operations, entities);
  }, [allOperations, entities, operations, surfaceOps, useSurfaceMetadata]);

  const listEndpoint = useMemo(() => {
    if (!useSurfaceMetadata) return undefined;
    return findSurfaceListOperation(domainOps, surfaceKey);
  }, [domainOps, surfaceKey, useSurfaceMetadata]);
  const detailOperation = useMemo(
    () =>
      useSurfaceMetadata
        ? findSurfaceDetailOperation(domainOps, surfaceKey)
        : undefined,
    [domainOps, surfaceKey, useSurfaceMetadata]
  );
  const actionOps = useMemo(
    () =>
      useSurfaceMetadata
        ? findSurfaceCollectionActions(domainOps, surfaceKey)
        : [],
    [domainOps, surfaceKey, useSurfaceMetadata]
  );
  const selectionActionOps = useMemo(
    () =>
      actionOps.filter(
        (operation) => getOperationClickyMeta(operation)?.supportsFilterMode
      ),
    [actionOps]
  );
  const collectionActionOps = useMemo(
    () =>
      actionOps.filter(
        (operation) => !getOperationClickyMeta(operation)?.supportsFilterMode
      ),
    [actionOps]
  );

  const listParameters = listEndpoint?.operation.parameters ?? EMPTY_PARAMETERS;
  const state = useOperationCatalogFilterState({
    listParameters,
    lockedValues,
    urlState,
    initialValues,
  });
  return {
    operations,
    filterShapes,
    isLoading,
    domainOps,
    listEndpoint,
    detailOperation,
    selectionActionOps,
    collectionActionOps,
    listParameters,
    lockedValues,
    state,
  };
}

export type CatalogOperations = ReturnType<typeof useCatalogOperations>;

export function useCatalogFilters(
  { client, filterPre }: OperationCatalogProps,
  {
    state,
    filterShapes,
    listEndpoint,
    listParameters,
    lockedValues,
  }: CatalogOperations
) {
  const { filters, setFilters, effectiveFilters, requestParameters } = state;
  const lookupParameters = useMemo(
    () => packLookupParameterValues(effectiveFilters, requestParameters),
    [effectiveFilters, requestParameters]
  );
  const lookupQuery = useQuery<OperationLookupResponse>({
    ...operationLookupQuery(client, listEndpoint, lookupParameters),
    enabled: !!listEndpoint && !!client.lookupFilters,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: 0,
  });

  const lookupSearch = useOperationFilterSearch(
    client,
    listEndpoint,
    effectiveFilters,
    requestParameters
  );

  const filterBarConfig = useMemo(() => {
    const options: ParameterFormOptions = {
      includeLocations: ["query"],
      lookupSearch,
      components: filterShapes,
      lockedValues,
      hideLocked: true,
    };
    if (lookupQuery.data != null) {
      options.lookup = lookupQuery.data;
    }
    return parametersToFormConfig(listParameters, filters, setFilters, options);
  }, [
    filters,
    setFilters,
    filterShapes,
    listParameters,
    lockedValues,
    lookupQuery.data,
    lookupSearch,
  ]);
  const followOrder = followRowOrder(filterBarConfig.sort?.value?.dir);
  const decoratedTimeRange = useMemo(
    () =>
      filterBarConfig.timeRange
        ? applyFilterExtensions(
            {
              key: "timeRange",
              kind: "date-range",
              label:
                filterBarConfig.timeRange.timeEnabled === false
                  ? "Date range"
                  : "Time range",
              ...filterBarConfig.timeRange,
            },
            filterPre
          )
        : undefined,
    [filterBarConfig.timeRange, filterPre]
  );
  const decoratedFilters = useMemo(() => {
    const next = filterBarConfig.filters.map((filter) =>
      applyFilterExtensions(filter, filterPre)
    );
    if (decoratedTimeRange?.placement === "overflow") {
      next.push(decoratedTimeRange);
    }
    return next;
  }, [decoratedTimeRange, filterBarConfig.filters, filterPre]);
  const cellFilters = useMemo(
    () =>
      Object.fromEntries(
        listParameters
          .filter((parameter) => parameter["x-clicky"]?.role === "filter")
          .map((parameter) => [
            parameter.name,
            parseMultiFilterValue(filters[parameter.name] ?? ""),
          ])
      ),
    [filters, listParameters]
  );
  const onCellFilterChange = useCallback(
    ({ key, value, mode }: CellFilterChange) => {
      if (
        !listParameters.some(
          (parameter) =>
            parameter.name === key && parameter["x-clicky"]?.role === "filter"
        )
      ) {
        throw new Error(
          `Clicky table column references unknown filter parameter ${key}`
        );
      }

      setFilters((current) => {
        const selected = parseMultiFilterValue(current[key] ?? "");
        if (mode === undefined) {
          delete selected[value];
        } else {
          selected[value] = mode;
        }

        const next = { ...current };
        const serialized = serializeMultiFilterValue(selected);
        if (serialized) {
          next[key] = serialized;
        } else {
          delete next[key];
        }

        const offset = listParameters.find(
          (parameter) => parameter["x-clicky"]?.role === "offset"
        );
        if (offset) next[offset.name] = "0";
        const cursor = cursorParameterName(listParameters);
        if (cursor) next[cursor] = "";
        return next;
      });
    },
    [listParameters, setFilters]
  );
  const resultFilterConfig = useMemo<OperationResultFilterConfig>(
    () => ({
      filters: decoratedFilters,
      cellFilters,
      onCellFilterChange,
      ...(filterBarConfig.search ? { search: filterBarConfig.search } : {}),
      ...(filterBarConfig.timeRange &&
      decoratedTimeRange?.placement !== "overflow"
        ? { timeRange: filterBarConfig.timeRange }
        : {}),
    }),
    [
      cellFilters,
      decoratedFilters,
      filterBarConfig.search,
      filterBarConfig.timeRange,
      decoratedTimeRange?.placement,
      onCellFilterChange,
    ]
  );

  return { filterBarConfig, followOrder, resultFilterConfig };
}
