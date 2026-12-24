import { useEffect, useMemo, useState } from "react";
import type { ParameterValues, ParameterValuesSetter } from "./formMetadata";
import {
  readOperationFiltersFromUrl,
  writeOperationFiltersToUrl,
} from "./operationCatalogUrl";
import type { OpenAPIParameter } from "./types";

export type OperationCatalogUrlState = false | { prefix: string };

export type OperationCatalogFilterState = {
  /** The FilterBar's own state — never includes a locked param. */
  filters: ParameterValues;
  setFilters: ParameterValuesSetter;
  /**
   * `filters` with `lockedValues` merged in. This is what every list request,
   * filter lookup and export/download URL is built from — locked values
   * always win, and a param a host has locked can never be overridden by
   * anything the FilterBar itself could produce.
   */
  effectiveFilters: ParameterValues;
  /**
   * The parameters a request is packed from: the declared ones plus every
   * locked name the operation does not declare. A host may pin a reserved
   * parameter the server accepts but leaves out of its spec, and dropping it
   * would silently run the request without the scope the host shows.
   */
  requestParameters: OpenAPIParameter[];
};

/**
 * useOperationCatalogFilterState owns OperationCatalog's filter state and its
 * two host-controlled overlays:
 *
 * - `lockedValues` are merged into every effective request but are never
 *   read from, or written to, the URL — they are the host's, not the
 *   reader's, to carry across a reload or a shared link.
 * - `urlState` decides whether (and under what key) the remaining, editable
 *   filters round-trip through the URL at all: unset keeps today's
 *   unprefixed behaviour, `false` turns it off, and `{ prefix }` namespaces
 *   every key so a catalog embedded in a host route (its own `?step=&tab=`)
 *   never collides with it.
 */
export function useOperationCatalogFilterState({
  listParameters,
  lockedValues,
  urlState,
  initialValues,
}: {
  listParameters: OpenAPIParameter[];
  lockedValues: ParameterValues;
  urlState: OperationCatalogUrlState | undefined;
  /**
   * Editable seed values applied only to a key the URL has no value for —
   * unlike `lockedValues`, these are ordinary starting `filters`: the reader
   * can change them, and a change round-trips through the URL like any other
   * edit. Never merged into `lockedValues` and never itself written to the
   * URL as a distinct concept (only the resulting `filters` value is).
   */
  initialValues?: ParameterValues;
}): OperationCatalogFilterState {
  // Read as primitives rather than the `urlState` object itself so an inline
  // object literal from the host does not retrigger the URL-write effect on
  // every render.
  const urlStateDisabled = urlState === false;
  const urlStatePrefix = urlState ? urlState.prefix : undefined;

  const [filters, setFilters] = useState<ParameterValues>(() => ({
    ...initialValues,
    ...(urlStateDisabled ? {} : readOperationFiltersFromUrl(urlStatePrefix)),
  }));

  const effectiveFilters = useMemo(
    () => ({ ...filters, ...lockedValues }),
    [filters, lockedValues]
  );

  const requestParameters = useMemo(() => {
    const declared = new Set(listParameters.map((parameter) => parameter.name));
    return [
      ...listParameters,
      ...Object.keys(lockedValues)
        .filter((name) => !declared.has(name))
        .map((name): OpenAPIParameter => ({ name, in: "query" })),
    ];
  }, [listParameters, lockedValues]);

  useEffect(() => {
    if (urlStateDisabled) return;
    writeOperationFiltersToUrl(
      filters,
      listParameters
        .map((parameter) => parameter.name)
        .filter(
          (name) => !Object.prototype.hasOwnProperty.call(lockedValues, name)
        ),
      urlStatePrefix
    );
  }, [filters, listParameters, lockedValues, urlStateDisabled, urlStatePrefix]);

  return { filters, setFilters, effectiveFilters, requestParameters };
}
