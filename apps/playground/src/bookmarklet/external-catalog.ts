import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { errorMessage, requestJson } from "../api";
import { FEEDBACK_UPDATED_EVENT, NAVIGATION_REFRESH_EVENT } from "../navigation/refresh";
import { queryClient, useQueryError } from "../query-client";
import type { ExternalPage } from "./model";
import { EXTERNAL_PAGES_ROUTE } from "../routes";

const CATALOG_EVENTS = [FEEDBACK_UPDATED_EVENT, NAVIGATION_REFRESH_EVENT] as const;
const NO_PAGES: ExternalPage[] = [];
const externalPagesQuery = {
  queryKey: ["external-pages"] as const,
  queryFn: async ({ signal }: { signal: AbortSignal }) => (await requestJson<{ pages: ExternalPage[] }>(EXTERNAL_PAGES_ROUTE, { signal })).pages,
};

/** A loaded external page, for code outside React; the hook below is what keeps the list fresh. */
export function externalPage(id: string) {
  return queryClient.getQueryData<ExternalPage[]>(externalPagesQuery.queryKey)?.find((page) => page.id === id);
}

export function useExternalCatalog() {
  const query = useQuery(externalPagesQuery, queryClient);
  const failure = useQueryError(query, "external-pages");
  useEffect(() => {
    // A capture happens in another tab, so coming back to this one (the query's own focus
    // refetch) or any feedback change is when the catalog can have moved.
    const update = () => void queryClient.invalidateQueries({ queryKey: externalPagesQuery.queryKey });
    for (const event of CATALOG_EVENTS) window.addEventListener(event, update);
    return () => {
      for (const event of CATALOG_EVENTS) window.removeEventListener(event, update);
    };
  }, []);
  const pages = query.data ?? NO_PAGES;
  const error = failure ? errorMessage(failure) : null;
  const loaded = query.data !== undefined || error !== null;
  return useMemo(() => ({ pages, error, loaded }), [pages, error, loaded]);
}
