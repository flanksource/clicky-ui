import {
  useEffect,
  useMemo,
  useState,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { ProfileColumn } from "../wizard/profileWizardModel";
import type { DataTableFilterSelection } from "../../data/data-table-filter-values";
import {
  serverFiltersToFilterBar,
  type DataTableFilterLookup,
  type DataTableServerColumn,
} from "../../data/data-table-server-filters";
import { OtelTraceTable } from "../../data/traces/otel/OtelTraceTable";
import { profileSpans } from "../../data/traces/otel/profile-spans";
import { profileTraceListing } from "../../data/traces/otel/profile-listing";
import { Clicky, type ClickyNode } from "../../data/Clicky";
import { Callout } from "../../data/Callout";
import { profileApiPath } from "../profileApi";
import type { ProfileWizardDraft } from "../wizard/profileWizardModel";

/**
 * The filters a table preview offers. The controls are the ones the service
 * describes for the draft's columns (the result columns of the mapping
 * response), built by the same serverFiltersToFilterBar the profile query
 * results use; applying one is the caller's to do, server-side, by sampling
 * again — the table never filters the rows it was given.
 */
export type ProfileMappingFilters = {
  selection: DataTableFilterSelection;
  onChange: Dispatch<SetStateAction<DataTableFilterSelection>>;
  lookupValues?: DataTableFilterLookup;
};

export function ProfileMappingPreview({
  profile,
  rows,
  onNormalized,
  filters,
}: {
  profile: ProfileWizardDraft;
  rows: Record<string, unknown>[];
  onNormalized?: (
    rows: Record<string, unknown>[],
    columns: ProfileColumn[]
  ) => void;
  filters?: ProfileMappingFilters;
}) {
  const normalizedCallback = useRef(onNormalized);
  normalizedCallback.current = onNormalized;
  const [result, setResult] = useState<{
    rows: Record<string, unknown>[];
    resultColumns?: DataTableServerColumn[];
    document: { node: ClickyNode };
    unresolvedColumns?: string[];
  }>();
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const filterConfig = useMemo(
    () =>
      filters && result?.resultColumns
        ? serverFiltersToFilterBar(
            result.resultColumns,
            filters.selection,
            filters.onChange,
            filters.lookupValues ? { lookupValues: filters.lookupValues } : {}
          )
        : undefined,
    [filters, result]
  );
  // A filtered sample may legitimately be empty, and its filter bar is how the
  // filter is cleared, so a preview that offers filters renders zero rows too.
  const idle = rows.length === 0 && !filters;
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [trace, setTrace] = useState<string>();
  const [span, setSpan] = useState<string>();
  const body = JSON.stringify({
    profile: {
      profile: profile.profile,
      provider: profile.provider,
      spans: profile.spans,
      search: profile.search,
      render: profile.render,
      columns: profile.columns,
      aliases: profile.aliases,
      ignore: profile.ignore,
      filters: profile.filters,
    },
    rows,
  });
  useEffect(() => {
    if (idle) return;
    const controller = new AbortController();
    setPending(true);
    setError("");
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const response = await fetch(
            profileApiPath("profile/sample/mapping"),
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body,
              signal: controller.signal,
            }
          );
          if (!response.ok) throw new Error(await response.text());
          const next = (await response.json()) as {
            normalizedRows: Record<string, unknown>[];
            availableColumns: ProfileColumn[];
            rows: Record<string, unknown>[];
            resultColumns?: DataTableServerColumn[];
            document: { node: ClickyNode };
            unresolvedColumns?: string[];
          };
          if (!next.document?.node)
            throw new Error(
              "the mapping response carried no rendered document"
            );
          if (filtersRef.current && !Array.isArray(next.resultColumns))
            throw new Error(
              "the mapping response carried no resultColumns to build filters from"
            );
          if (!controller.signal.aborted) {
            setResult(next);
            normalizedCallback.current?.(
              next.normalizedRows,
              next.availableColumns
            );
          }
        } catch (error) {
          if (!controller.signal.aborted)
            setError(error instanceof Error ? error.message : String(error));
        } finally {
          if (!controller.signal.aborted) setPending(false);
        }
      })();
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [body, idle]);
  if (idle) return <p>Run a sample in Query to preview mappings.</p>;
  if (error) return <p role="alert">Cannot preview mappings: {error}</p>;
  // A table keeps showing the last rendering while an edit is remapped, so the
  // preview updates in place instead of blinking to a status line per keystroke.
  if (!result || (pending && profile.render === "traces"))
    return <p role="status">Updating mapping preview…</p>;
  // The service names the declared columns no sampled row has a value for. That
  // is a warning, never a refusal: the data may simply not carry them yet.
  const unresolved = result.unresolvedColumns?.length ? (
    <div role="status" aria-label="Unresolved columns" className="shrink-0">
      <Callout
        variant="warning"
        label="No sampled values"
        className="my-0 mb-2"
      >
        No sampled row has a value for {result.unresolvedColumns.join(", ")}.
        They fill in once the data carries their source; otherwise check where
        they read from.
      </Callout>
    </div>
  ) : null;
  if (profile.render !== "traces")
    return (
      <div aria-busy={pending} className="flex h-full min-h-0 flex-col">
        {unresolved}
        <Clicky
          data={result.document.node}
          className="flex min-h-0 flex-1 flex-col"
          {...(filterConfig?.filters.length
            ? { externalFilters: filterConfig.filters }
            : {})}
          {...(filterConfig?.timeRange
            ? { timeRange: filterConfig.timeRange }
            : {})}
        />
      </div>
    );
  try {
    return (
      <>
        {unresolved}
        <OtelTraceTable
          spans={profileSpans(result.rows)}
          listing={{
            ...profileTraceListing(result.rows, result.document.node),
            linkRows: false,
          }}
          onSelectTrace={(id) => {
            setTrace(id);
            setSpan(undefined);
          }}
          onSelectSpan={setSpan}
          traceHref={(id) => `#trace=${encodeURIComponent(id)}`}
          {...(trace ? { selectedTraceId: trace } : {})}
          {...(span ? { selectedSpanId: span } : {})}
        />
      </>
    );
  } catch (error) {
    return (
      <p role="alert">
        Cannot preview traces:{" "}
        {error instanceof Error ? error.message : String(error)}
      </p>
    );
  }
}
