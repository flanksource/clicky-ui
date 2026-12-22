import { useMemo, type ReactNode } from "react";
import { Button } from "../../../components";
import type { DataTableProps } from "../../DataTable";
import { OtelTraceDetail } from "./OtelTraceDetail";
import { ResultTable } from "./TraceResults";
import type { Span, Summary } from "./api";
import { spanTraces, traceRoot } from "./span-traces";
import { DataTable, type DataTableColumn } from "../../DataTable";
import { ServerTimingBadge } from "../../ServerTimingBadge";
import { Callout } from "../../Callout";
import type { ServerTimingMetric } from "../../server-timing";
import {
  FilterBar,
  type FilterBarFilter,
  type FilterBarSearchProps,
} from "../../../components/FilterBar";

export type OtelTraceTableProps = Pick<
  DataTableProps<Summary>,
  | "externalFilters"
  | "externalSearch"
  | "externalTimeRange"
  | "pagination"
  | "infinite"
  | "loading"
  | "menuActions"
  | "sort"
  | "onSortChange"
  | "manualSort"
  | "cellFilters"
  | "onCellFilterChange"
> & {
  spans: readonly Span[];
  listing?: {
    rows: Record<string, unknown>[];
    columns: DataTableColumn<Record<string, unknown>>[];
    linkRows?: boolean;
  };
  selectedTraceId?: string;
  selectedSpanId?: string;
  onSelectTrace: (id?: string) => void;
  onSelectSpan: (id: string) => void;
  traceHref: (id: string) => string;
  /** Places the open trace's title elsewhere (e.g. a breadcrumb in the app shell's top bar), replacing the inline "Back to traces" link. */
  renderTraceTitle?: (title: ReactNode) => ReactNode;
  /** The listing response's Server-Timing metrics, shown as a badge in the listing's filter bar. */
  serverTiming?: readonly ServerTimingMetric[];
  /**
   * The selected trace fetched on its own, so the listing's span filters and
   * paging never decide which of its spans exist. Without it the trace is
   * assembled from `spans`, which can leave it incomplete.
   */
  openTrace?: OtelOpenTrace;
};

export type OtelOpenTrace = {
  /** The trace's spans loaded so far, across every page fetched. */
  spans: readonly Span[];
  /** Spans the source holds for the trace, when it reports a count. */
  total?: number;
  loading: boolean;
  /** Nothing usable loaded; replaces the trace. */
  error?: string;
  /** The spans shown are incomplete (e.g. the source stopped paging); shown above the trace. */
  warning?: string;
  /** Fetches the next page; set only while the source has more spans. */
  onLoadMore?: () => void;
  /** Spans the active filters select, matched by the source; unset when no filter is active. */
  matchingSpanIds?: ReadonlySet<string>;
  /** Server time spent loading the trace so far, summed across its requests. */
  serverTiming?: readonly ServerTimingMetric[];
};

export function OtelTraceTable({
  spans,
  listing,
  selectedTraceId,
  selectedSpanId,
  onSelectTrace,
  onSelectSpan,
  traceHref,
  renderTraceTitle,
  serverTiming,
  openTrace,
  ...tableProps
}: OtelTraceTableProps) {
  const listingRows = listing?.rows;
  const listingColumns = listing?.columns;
  const listedColumns = useMemo(() => listingColumns && withLoadedSpans(listingColumns), [listingColumns]);
  const result = useMemo(() => {
    try {
      const traces = spanTraces(spans);
      // One row per trace, at its root span's position in the loaded rows: those
      // arrive in the server's sort, which the listing must keep. The detail
      // view does not use them, so they are only mapped while listing.
      const rows =
        listingRows && !selectedTraceId
          ? traces
              .map((trace) => {
                const root = traceRoot(trace.spans);
                const position = listingRows.findIndex((row) => {
                  const span = row._trace as Span | undefined;
                  return span?.traceId === root.traceId && span.spanId === root.spanId;
                });
                if (position < 0)
                  throw new Error(`Trace ${root.traceId} is missing its mapped root row`);
                return {
                  position,
                  row: {
                    ...listingRows[position]!,
                    _traceId: trace.summary.traceId,
                    _loaded: { spans: trace.summary.spanCount, errors: trace.summary.errors, partial: Boolean(root.parentId) },
                  },
                };
              })
              .sort((a, b) => a.position - b.position)
              .map(({ row }) => row)
          : undefined;
      return { traces, rows };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }, [spans, listingRows, selectedTraceId]);
  const opened = useMemo(() => {
    if (!openTrace) return undefined;
    try {
      return { trace: spanTraces(openTrace.spans).find((trace) => trace.summary.traceId === selectedTraceId) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }, [openTrace, selectedTraceId]);
  const selected = opened
    ? opened.trace
    : result.traces?.find((trace) => trace.summary.traceId === selectedTraceId);
  const openError = openTrace?.error ?? opened?.error;
  const timeRange = tableProps.externalTimeRange;
  const openHeader = openTrace && (
    <OpenTraceHeader trace={openTrace} filters={tableProps.externalFilters} search={tableProps.externalSearch} />
  );
  return (
    // A flex column so the listing's DataTable fills a bounded parent: its body
    // scrolls and the pagination footer stays on screen.
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      {!(selectedTraceId && openTrace) && (
        <p className="shrink-0 text-sm text-muted-foreground">
          Traces from loaded rows. Filters and paging can leave traces incomplete.
          {listing && " A partial trace shows its first loaded span, not the trace: open it to load every span."}
        </p>
      )}
      {result.error && !(selectedTraceId && openTrace) ? (
        <p role="alert">Cannot render traces: {result.error}</p>
      ) : selectedTraceId ? (
        <>
          {!renderTraceTitle ? (
            <Button variant="link" className="self-start" onClick={() => onSelectTrace()}>
              Back to traces
            </Button>
          ) : (
            // Until the trace's spans give it a title, its ID holds the placed
            // title — and with it the host's way back — on screen.
            !selected && renderTraceTitle(<code className="truncate text-sm">{selectedTraceId}</code>)
          )}
          {openError ? (
            <p role="alert">Cannot load trace: {openError}</p>
          ) : selected ? (
            <OtelTraceDetail
              trace={selected}
              {...(selectedSpanId ? { selectedSpanId } : {})}
              {...(renderTraceTitle ? { renderTitle: renderTraceTitle } : {})}
              {...(openTrace?.matchingSpanIds ? { visibleSpanIds: openTrace.matchingSpanIds } : {})}
              {...(openHeader ? { header: openHeader } : {})}
              onSelectSpan={onSelectSpan}
            />
          ) : openTrace?.onLoadMore ? openHeader : openTrace?.loading ? (
            <p role="status">Loading trace…</p>
          ) : (
            <>
              {openTrace && timeRange && <FilterBar filters={[]} timeRange={timeRange} />}
              <p role="status">{missingTrace(Boolean(openTrace), timeRange)}</p>
            </>
          )}
        </>
      ) : listing ? (
        <DataTable
          {...tableProps}
          {...(serverTiming?.length
            ? { filterBarProps: { trailing: <ServerTimingBadge metrics={serverTiming} /> } }
            : {})}
          data={result.rows!}
          columns={listedColumns!}
          {...(tableProps.pagination
            ? { pagination: { ...tableProps.pagination, counted: spansOnPage(spans.length, result.rows!.length) } }
            : {})}
          autoFilter={false}
          getRowId={(row) => String(row._traceId)}
          onRowClick={(row) => onSelectTrace(String(row._traceId))}
          {...(listing.linkRows === false
            ? {}
            : {
                getRowHref: (row: Record<string, unknown>) =>
                  traceHref(String(row._traceId)),
              })}
        />
      ) : (
        <ResultTable
          traces={result.traces!.map((trace) => trace.summary)}
          href={traceHref}
          onOpen={onSelectTrace}
          now={Date.now()}
          tableProps={tableProps}
        />
      )}
    </div>
  );
}

function spansOnPage(spans: number, traces: number) {
  return { noun: `spans · ${traces.toLocaleString()} ${traces === 1 ? "trace" : "traces"} on this page`, onPage: spans };
}

function missingTrace(fetched: boolean, range: OtelTraceTableProps["externalTimeRange"]): string {
  if (!fetched) return "This trace is not in the loaded rows. Return to traces or adjust the profile filters.";
  if (!range?.from) return "The source holds no spans for this trace.";
  return `No spans of this trace start between ${range.from} and ${range.to || "now"}. Widen the time range to look further.`;
}

type ListedRow = Record<string, unknown>;
type LoadedSpans = { spans: number; errors: number; partial: boolean };

/**
 * A listed trace is only the spans that reached this page. When its root is not
 * one of them the row's cells belong to some other span, whose status and
 * duration say nothing about the trace, so they are muted and the row says so.
 */
function withLoadedSpans(columns: DataTableColumn<ListedRow>[]): DataTableColumn<ListedRow>[] {
  const spans: DataTableColumn<ListedRow> = {
    key: "_loaded",
    label: "Loaded spans",
    shrink: true,
    sortable: false,
    filterable: false,
    render: (_value, row) => {
      const loaded = row._loaded as LoadedSpans;
      return (
        <span className="flex items-center gap-1.5 whitespace-nowrap tabular-nums">
          {loaded.spans.toLocaleString()}
          {loaded.errors > 0 && (
            <span className="font-medium text-destructive">
              {loaded.errors.toLocaleString()} {loaded.errors === 1 ? "error" : "errors"}
            </span>
          )}
          {loaded.partial && (
            <span
              className="rounded border border-amber-500/50 px-1 text-xs text-amber-700 dark:text-amber-400"
              title="The root span is not loaded. The other cells show the first loaded span, not the trace."
            >
              Partial
            </span>
          )}
        </span>
      );
    },
  };
  const own = columns.map((column) => {
    const render = column.render;
    if (!render) return column;
    return {
      ...column,
      render: (value: unknown, row: ListedRow) =>
        (row._loaded as LoadedSpans).partial ? (
          <span className="italic opacity-60">{render(value, row)}</span>
        ) : (
          render(value, row)
        ),
    };
  });
  return [...own.slice(0, 1), spans, ...own.slice(1)];
}

// The listing's filter bar, carried into the open trace: the same controls
// now pick spans inside it rather than which traces the listing shows.
function OpenTraceHeader({
  trace,
  filters,
  search,
}: {
  trace: OtelOpenTrace;
  filters: FilterBarFilter[] | undefined;
  search: FilterBarSearchProps | undefined;
}) {
  const { total, onLoadMore, matchingSpanIds } = trace;
  const loaded = trace.spans.length;
  const progress = [
    onLoadMore || (total !== undefined && loaded < total)
      ? `${loaded}${total === undefined ? "" : ` of ${total}`} spans loaded`
      : undefined,
    matchingSpanIds
      ? `${matchingSpanIds.size}${total === undefined ? " loaded" : ` of ${total}`} spans match`
      : undefined,
  ].filter(Boolean);
  return (
    <div className="space-y-2">
      {trace.warning && (
        <Callout variant="warning" title="Incomplete trace">
          <p className="whitespace-pre-line text-sm">{trace.warning}</p>
        </Callout>
      )}
      {(filters?.length || search || trace.serverTiming?.length) && (
        <FilterBar
          filters={filters ?? []}
          {...(search ? { search } : {})}
          {...(trace.serverTiming?.length
            ? { trailing: <ServerTimingBadge metrics={trace.serverTiming} /> }
            : {})}
        />
      )}
      {(progress.length > 0 || trace.loading) && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span role="status">
            {progress.join(" · ")}
            {trace.loading ? `${progress.length ? " · " : ""}loading…` : ""}
          </span>
          {trace.onLoadMore && !trace.loading && (
            <Button size="sm" variant="outline" onClick={trace.onLoadMore}>
              Load more spans
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
