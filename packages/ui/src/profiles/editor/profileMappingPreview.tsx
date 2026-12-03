import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useRef,
  type Dispatch,
  type ReactNode,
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
import { cn } from "../../lib/utils";
import { profileApiPath } from "../profileApi";
import type { ProfileWizardDraft } from "../wizard/profileWizardModel";
import { parseSampleError, PAYLOAD_TOO_LARGE, SAMPLE_EXPIRED, type SampleError } from "./sampleError";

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

/** Where the preview stands, for a caller that summarises it elsewhere. */
export type ProfileMappingPreviewStatus = "idle" | "updating" | "ready" | "failed";

/** Why the service found no sampled value for a declared column. */
type UnresolvedColumn = { name: string; reason: "no_source" | "no_value" };

type MappingResult = {
  rows: Record<string, unknown>[];
  resultColumns?: DataTableServerColumn[];
  document: { node: ClickyNode };
  unresolvedColumns?: UnresolvedColumn[];
};

const UNRESOLVED_REASONS = new Set(["no_source", "no_value"]);

export function ProfileMappingPreview({
  profile,
  sampleId,
  onNormalized,
  filters,
  stale = false,
  onSampleExpired,
  onSelectColumn,
  onStatusChange,
}: {
  profile: ProfileWizardDraft;
  /**
   * The sample /profile/sample retained. The service maps its rows where they
   * are: they are its own output, often megabytes of documents, and sending
   * them back on every edit overran the request limit.
   */
  sampleId: string | undefined;
  onNormalized?: (
    rows: Record<string, unknown>[],
    columns: ProfileColumn[]
  ) => void;
  filters?: ProfileMappingFilters;
  /** The rows shown are not the ones last asked for; they are dimmed. */
  stale?: boolean;
  /** The service no longer holds the sample: sample again. */
  onSampleExpired?: () => void;
  /** Opens a column the unresolved-columns warning names. */
  onSelectColumn?: (name: string) => void;
  onStatusChange?: (status: ProfileMappingPreviewStatus) => void;
}) {
  const normalizedCallback = useRef(onNormalized);
  const expiredCallback = useRef(onSampleExpired);
  const statusCallback = useRef(onStatusChange);
  const [result, setResult] = useState<MappingResult>();
  const filtersRef = useRef(filters);
  useLayoutEffect(() => {
    normalizedCallback.current = onNormalized;
    expiredCallback.current = onSampleExpired;
    statusCallback.current = onStatusChange;
    filtersRef.current = filters;
  }, [onNormalized, onSampleExpired, onStatusChange, filters]);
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
  const idle = !sampleId;
  const [failure, setFailure] = useState<SampleError>();
  // An expired sample is sampled again once. The new sample expiring too,
  // before any mapping succeeded, means the service is not keeping samples at
  // all: sampling again would only repeat it, so that is a failure to show.
  const resampleRequested = useRef(false);
  const [resampling, setResampling] = useState(false);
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
    sampleId,
  });
  useEffect(() => {
    if (idle) return;
    const controller = new AbortController();
    setPending(true);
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
          if (!response.ok) {
            const error = parseSampleError(await response.text());
            if (controller.signal.aborted) return;
            const resample =
              error.code === SAMPLE_EXPIRED &&
              Boolean(expiredCallback.current) &&
              !resampleRequested.current;
            setResampling(resample);
            if (resample) {
              resampleRequested.current = true;
              setFailure(error);
              expiredCallback.current?.();
              return;
            }
            setFailure(
              error.code === SAMPLE_EXPIRED && resampleRequested.current
                ? { ...error, hint: SAMPLE_LOST_AGAIN }
                : error
            );
            return;
          }
          const next = (await response.json()) as MappingResult & {
            normalizedRows: Record<string, unknown>[];
            availableColumns: ProfileColumn[];
          };
          if (!next.document?.node)
            throw new Error(
              "the mapping response carried no rendered document"
            );
          if (filtersRef.current && !Array.isArray(next.resultColumns))
            throw new Error(
              "the mapping response carried no resultColumns to build filters from"
            );
          const unknown = next.unresolvedColumns?.find((column) => !UNRESOLVED_REASONS.has(column.reason));
          if (unknown)
            throw new Error(
              `the mapping response gave column ${unknown.name} an unknown unresolved reason ${String(unknown.reason)}`
            );
          if (!controller.signal.aborted) {
            resampleRequested.current = false;
            setResampling(false);
            setResult(next);
            setFailure(undefined);
            normalizedCallback.current?.(
              next.normalizedRows,
              next.availableColumns
            );
          }
        } catch (error) {
          if (!controller.signal.aborted) {
            setResampling(false);
            setFailure({ message: error instanceof Error ? error.message : String(error) });
          }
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
  // An expired sample the caller is replacing is an update in progress, not a
  // failure the author has to act on.
  const status: ProfileMappingPreviewStatus = idle
    ? "idle"
    : failure && !resampling
      ? "failed"
      : pending || !result || resampling
        ? "updating"
        : "ready";
  useEffect(() => {
    statusCallback.current?.(status);
  }, [status]);

  if (idle) return <p>Run a sample in Query to preview mappings.</p>;
  const notice = failure ? (
    <MappingFailure failure={failure} kept={Boolean(result)} resampling={resampling} />
  ) : null;
  // A table keeps showing the last rendering while an edit is remapped, so the
  // preview updates in place instead of blinking to a status line per keystroke.
  if (!result)
    return notice ?? <p role="status">Updating mapping preview…</p>;
  if (pending && !failure && profile.render === "traces")
    return <p role="status">Updating mapping preview…</p>;
  // Everything under a failure describes the last preview that succeeded.
  const dimmed = stale || Boolean(failure);
  // The service names the declared columns no sampled row has a value for. That
  // is a warning, never a refusal: the data may simply not carry them yet.
  const unresolved = result.unresolvedColumns?.length ? (
    <UnresolvedColumns
      columns={result.unresolvedColumns}
      dimmed={dimmed}
      {...(onSelectColumn ? { onSelectColumn } : {})}
    />
  ) : null;
  if (profile.render !== "traces")
    return (
      <div aria-busy={pending} className="flex h-full min-h-0 flex-col">
        {notice}
        {unresolved}
        <Clicky
          data={result.document.node}
          className={cn("flex min-h-0 flex-1 flex-col", dimmed && "opacity-50")}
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
      <div aria-busy={pending} className="flex h-full min-h-0 flex-col">
        {notice}
        {unresolved}
        <div className={cn("min-h-0 flex-1", dimmed && "opacity-50")}>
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
        </div>
      </div>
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

const SAMPLE_LOST_AGAIN =
  "The sample taken to replace an expired one was gone before it could be previewed too, so the service is not keeping samples between requests. Sampling again would repeat this.";

const FAILURE_TITLES: Record<string, string> = {
  [SAMPLE_EXPIRED]: "Sample expired",
  [PAYLOAD_TOO_LARGE]: "Preview request too large",
};

/**
 * What went wrong, in the service's words, with its hint and with what the
 * pane still shows. An expired sample the editor is replacing is a status, not
 * an alert: nothing is wrong with the draft.
 */
function MappingFailure({
  failure,
  kept,
  resampling,
}: {
  failure: SampleError;
  kept: boolean;
  resampling: boolean;
}) {
  const title = (failure.code && FAILURE_TITLES[failure.code]) || "Preview failed";
  return (
    <div
      role={resampling ? "status" : "alert"}
      aria-label={resampling ? title : undefined}
      className="shrink-0"
    >
      <Callout variant={resampling ? "note" : "caution"} label={title} className="my-0 mb-2">
        <p>Cannot preview mappings: {failure.message}</p>
        {failure.hint ? <p>{failure.hint}</p> : null}
        {resampling ? <p>Sampling again…</p> : null}
        {kept ? (
          <p className="text-muted-foreground">
            The table below is the last preview that succeeded.
          </p>
        ) : null}
      </Callout>
    </div>
  );
}

function UnresolvedColumns({
  columns,
  dimmed,
  onSelectColumn,
}: {
  columns: UnresolvedColumn[];
  dimmed: boolean;
  onSelectColumn?: (name: string) => void;
}) {
  const names = (list: UnresolvedColumn[]): ReactNode =>
    list.map((column, index) => (
      <Fragment key={column.name}>
        {index > 0 ? ", " : null}
        {onSelectColumn ? (
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => onSelectColumn(column.name)}
          >
            {column.name}
          </button>
        ) : (
          <span className="font-medium">{column.name}</span>
        )}
      </Fragment>
    ));
  const noSource = columns.filter((column) => column.reason === "no_source");
  const noValue = columns.filter((column) => column.reason === "no_value");
  return (
    <div role="status" aria-label="Unresolved columns" className={cn("shrink-0", dimmed && "opacity-50")}>
      <Callout variant="warning" label="No sampled values" className="my-0 mb-2">
        {noSource.length ? (
          <p>
            {names(noSource)} {noSource.length === 1 ? "has" : "have"} no source
            yet: pick a field or write an expression for{" "}
            {noSource.length === 1 ? "it" : "them"}.
          </p>
        ) : null}
        {noValue.length ? (
          <p>
            No sampled row has a value for {names(noValue)}. They fill in once
            the data carries what they read; otherwise check their source.
          </p>
        ) : null}
      </Callout>
    </div>
  );
}
