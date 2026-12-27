import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button, SearchInput } from "../../../components";
import { UiLoader, UiRefresh } from "../../../icons";
import { useSearchExport, type SearchExportUrl } from "./search-export";
import { useQueryBar } from "./QueryBar";
import { ResultTable } from "./TraceResults";
import { Scatter } from "./TraceScatter";
import { clock } from "./result-model";
import { NEW_SEARCH, type SearchValues, type SearchResult, type Source } from "./api";
import type { TraceLookup } from "./lookup";

const NO_RUNS: string[] = [];

export function OtelTraceSearch({ value, result, sources, runs = NO_RUNS, loading = false, error, onChange, onOpen, href, onCancel, onRetry, allowRecords = true, pinned, lookup, embedded = false, renderJump, instead, exportUrl, continuation, scroll }: {
  continuation?: { loading: boolean; onLoadMore: () => void; error?: string };
  scroll?: { current: number };
  value: SearchValues; result?: SearchResult; sources: Source[]; runs?: string[];
  loading?: boolean; error?: string; onChange: (value: Partial<SearchValues>) => void;
  onOpen: (id: string) => void; href: (id: string) => string; onCancel: () => void; onRetry: () => void;
  allowRecords?: boolean;
  /** Filter entries the page fixes: shown as selected, and kept by every change. */
  pinned?: SearchValues;
  /** Finds what the filters offer, from useTraceLookup. */
  lookup?: TraceLookup;
  /** The page around the search already names it and picks the source, so neither is repeated. */
  embedded?: boolean;
  /** Places the "Jump to trace ID" form elsewhere, e.g. an app shell's top bar; rendered above the results when unset. */
  renderJump?: (form: ReactNode) => ReactNode;
  /** Shown under the filters in place of the results, when there is nothing to search. */
  instead?: ReactNode;
  /** Where the traces a search finds are downloaded. Unset offers no export. */
  exportUrl?: SearchExportUrl;
}) {
  const [jump, setJump] = useState("");
  const [notice, setNotice] = useState<string>();
  const [cancelled, setCancelled] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!loading) return;
    setCancelled(false);
    const start = Date.now();
    setElapsed(0);
    const timer = setInterval(() => setElapsed(Date.now() - start), 100);
    return () => clearInterval(timer);
  }, [loading]);
  const bar = useQueryBar({ value, sources, runs, allowRecords, onChange, onError: setNotice, hideSource: embedded, ...(lookup ? { lookup } : {}), ...(pinned ? { pinned } : {}) });
  const { shown, stale } = useLastResult(value, result, { loading, error });
  const container = useRef<HTMLDivElement>(null);
  const snapshot = result?.asOf;
  const answered = Boolean(result);
  useLayoutEffect(() => {
    const node = container.current;
    // The previous rows stay where the reader left them until the next ones arrive.
    if (!node || !scroll || !answered) return;
    const remember = () => { scroll.current = node.scrollTop; };
    const restore = () => {
      node.scrollTop = scroll.current;
      node.addEventListener("scroll", remember);
    };
    // The virtualizer attaches its spacer rows after the scroll element mounts.
    const frame = requestAnimationFrame(restore);
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener("scroll", remember);
    };
  }, [scroll, snapshot, answered]);
  const exporter = useSearchExport({ value: { ...value, asOf: shown?.asOf }, result: stale || loading ? undefined : shown, url: exportUrl });
  const refresh = () => (value.asOf ? onChange(NEW_SEARCH) : onRetry());
  const jumpForm = <form className="flex min-w-0 gap-2" onSubmit={event => {
    event.preventDefault();
    if (!/^(?:[a-f0-9]{16}|[a-f0-9]{32})$/i.test(jump.trim())) return setNotice("A trace ID is 16 or 32 hex characters.");
    setNotice(undefined); onOpen(jump.trim().toLowerCase());
  }}>
    <SearchInput shortcut={null} aria-label="Trace ID" placeholder="Jump to trace ID" value={jump} onChange={setJump} /><Button type="submit" variant="outline">Open</Button>
  </form>;
  const progress = loading && <span className="flex items-center gap-1.5">
    <span role="status" className="flex items-center gap-1.5 tabular-nums"><UiLoader className="size-3.5 animate-spin" aria-hidden />Searching… {(elapsed / 1000).toFixed(1)} s</span>
    <Button size="sm" variant="ghost" className="h-5 px-1.5 text-xs" onClick={() => { setCancelled(true); onCancel(); }}>Cancel</Button>
  </span>;
  const summary = <span className="flex items-center gap-3 text-xs text-muted-foreground">{progress}{shown && <Total result={shown} />}</span>;
  return <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
    {renderJump?.(jumpForm)}
    {(!embedded || !renderJump) && <div className="flex flex-wrap items-center justify-between gap-2">
      {!embedded && <h2 className="text-xl font-semibold">Traces</h2>}
      {!renderJump && jumpForm}
    </div>}
    <ResultTable traces={shown?.traces ?? []} href={href} now={Date.now()}
      filter={{ value, onChange: next => onChange({ ...next, ...NEW_SEARCH }) }} tableProps={{
      externalFilters: bar.filters,
      externalTimeRange: bar.timeRange,
      filterBarProps: {
        overflowActions: bar.overflowActions,
        trailing: <Button size="icon" variant="outline" className="size-7" aria-label="Refresh" title="Search again for the newest traces" disabled={loading} onClick={refresh}><UiRefresh className="size-3.5" aria-hidden /></Button>,
      },
      toolbarPanel: <>
        {bar.spanRows}
        <SearchMessages notice={notice} cancelled={cancelled && !loading} error={error} result={shown} stale={stale} onRetry={onRetry} />
        {instead ?? (shown?.traces.length ? <Scatter traces={shown.traces} onOpen={onOpen} href={href} stale={stale} summary={summary} /> : (shown || loading) && <div className="@container/traces flex h-5 shrink-0 items-center">{summary}</div>)}
      </>,
      loading,
      menuActions: exporter.action ? [exporter.action] : [],
      ...(instead ? { scrollContainerClassName: "hidden" } : { scrollContainerClassName: "min-h-28" }),
      ...(shown ? {} : { emptyMessage: "No results yet." }),
      virtualize: true,
      scrollContainerRef: container,
      ...(continuation ? { infinite: {
        hasMore: Boolean(result?.nextToken && !continuation.error && !loading && !stale),
        loading: continuation.loading,
        onLoadMore: continuation.onLoadMore,
      } } : {}),
    }} />
    {continuation?.error && <div role="alert" className="flex shrink-0 items-center gap-2 text-xs">
      {continuation.error}
      {continuation.error.includes("expired")
        ? <Button size="sm" onClick={refresh}>Refresh search</Button>
        : <Button size="sm" onClick={continuation.onLoadMore}>Retry loading more</Button>}
    </div>}
    {exporter.dialog}
  </section>;
}

/** The result to show: the last one of the same source until the search after it answers. */
function useLastResult(value: SearchValues, result: SearchResult | undefined, { loading, error }: { loading: boolean; error: string | undefined }) {
  const source = JSON.stringify([value.source, value.run, value.index, value.format]);
  const [last, setLast] = useState<{ source: string; result: SearchResult }>();
  // While loading, result may still be another source's.
  if (result && !loading && !error && (last?.result !== result || last.source !== source)) setLast({ source, result });
  const shown = result ?? (last?.source === source ? last.result : undefined);
  return { shown, stale: Boolean(shown && !loading && (error || !result)) };
}

/** How many traces match on every page, and when they were counted. */
function Total({ result }: { result: SearchResult }) {
  const one = result.total === 1 && !result.totalIsMinimum;
  return <span title="Across the search, newest first">
    <span className="font-medium text-foreground">{result.total.toLocaleString()}{result.totalIsMinimum ? "+" : ""}</span> {one ? "trace matches" : "traces match"}{result.asOf && <span className="hidden @2xl/traces:inline"> as of {clock(Date.parse(result.asOf))}</span>}
  </span>;
}

function SearchMessages({ notice, cancelled, error, result, stale, onRetry }: {
  notice: string | undefined; cancelled: boolean; error: string | undefined; result: SearchResult | undefined; stale: boolean; onRetry: () => void;
}) {
  return <>
    {notice && <p role="alert">{notice}</p>}
    {cancelled && <p role="status">Search cancelled. Any results shown are from the previous search. <Button size="sm" variant="outline" onClick={onRetry}>Search again</Button></p>}
    {error && <div role="alert" className="flex shrink-0 flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-2 py-1 text-xs">
      {stale && <span className="font-medium">Showing results from the previous search{result?.asOf ? `, made at ${clock(Date.parse(result.asOf))}` : ""}.</span>}
      <span className="min-w-0 break-words">{error}</span> <Button size="sm" variant="outline" className="h-6 text-xs" onClick={onRetry}>Retry</Button>
    </div>}
  </>;
}
