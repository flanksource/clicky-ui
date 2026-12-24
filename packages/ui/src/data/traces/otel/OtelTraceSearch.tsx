import { useEffect, useState } from "react";
import { Button, SearchInput } from "../../../components";
import { UiLoader } from "../../../icons";
import { Callout } from "../../Callout";
import { QueryBar } from "./QueryBar";
import { ResultSummary, ResultTable, Scatter } from "./TraceResults";
import type { SearchValues, SearchResult, Source } from "./api";
import type { TraceLookup } from "./lookup";

/** The search's page size when the request names none, as the trace search service defaults it. */
const DEFAULT_LIMIT = 100;
const NO_RUNS: string[] = [];

export function OtelTraceSearch({ value, result, sources, runs = NO_RUNS, loading = false, error, onChange, onOpen, href, onCancel, onRetry, allowRecords = true, pinned, lookup, embedded = false }: {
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
  const limit = value.limit || DEFAULT_LIMIT;
  return <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
    <form className="flex flex-wrap items-center justify-between gap-2" onSubmit={event => {
      event.preventDefault();
      if (!/^(?:[a-f0-9]{16}|[a-f0-9]{32})$/i.test(jump.trim())) return setNotice("A trace ID is 16 or 32 hex characters.");
      setNotice(undefined); onOpen(jump.trim().toLowerCase());
    }}>
      {!embedded && <h2 className="text-xl font-semibold">Traces</h2>}
      <div className="flex min-w-0 gap-2"><SearchInput shortcut={null} aria-label="Trace ID" placeholder="Jump to trace ID" value={jump} onChange={setJump} /><Button type="submit" variant="outline">Open</Button></div>
    </form>
    {result && <div aria-busy={loading} className="flex min-w-0 flex-col gap-3">
      <ResultSummary result={result} />
      {result.traces.length > 0 && <Scatter traces={result.traces} onOpen={onOpen} />}
    </div>}
    <QueryBar value={value} sources={sources} runs={runs} allowRecords={allowRecords} onChange={onChange} onError={setNotice} hideSource={embedded} {...(lookup ? { lookup } : {})} {...(pinned ? { pinned } : {})}
      trailing={loading && <span className="inline-flex h-7 items-center rounded-md border border-input bg-background text-xs">
        <span role="status" className="flex items-center gap-1.5 whitespace-nowrap px-2 tabular-nums text-muted-foreground"><UiLoader className="size-3.5 animate-spin" aria-hidden />Searching… {(elapsed / 1000).toFixed(1)} s</span>
        <Button size="sm" variant="ghost" className="h-full rounded-l-none border-l border-input px-2 text-xs" onClick={() => { setCancelled(true); onCancel(); }}>Cancel</Button>
      </span>} />
    <SearchMessages notice={notice} cancelled={cancelled && !loading} error={error} result={result} onRetry={onRetry} />
    {result && <div aria-busy={loading} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ResultTable traces={result.traces} href={href} onOpen={onOpen} now={Date.now()}
        attributeFilter={{ attributes: value.attributes ?? {}, onChange: attributes => onChange({ attributes, offset: undefined }) }} tableProps={{
        pagination: {
          page: Math.floor((value.offset ?? 0) / limit), pageSize: limit,
          // One more, so the next page can be asked for: it finds how many more there are.
          total: result.total + (result.totalIsMinimum ? 1 : 0),
          onPageChange: page => onChange({ offset: page * limit || undefined }),
          onPageSizeChange: pageSize => onChange({ limit: pageSize, offset: undefined }),
        },
      }} />
    </div>}
  </section>;
}

function SearchMessages({ notice, cancelled, error, result, onRetry }: {
  notice: string | undefined; cancelled: boolean; error: string | undefined; result: SearchResult | undefined; onRetry: () => void;
}) {
  return <>
    {notice && <p role="alert">{notice}</p>}
    {cancelled && <p role="status">Search cancelled. Any results shown are from the previous search. <Button size="sm" variant="outline" onClick={onRetry}>Search again</Button></p>}
    {error && result && <p role="status">Showing results from the previous search.</p>}
    {error && <div role="alert">{error} <Button size="sm" variant="outline" onClick={onRetry}>Retry</Button></div>}
    {result?.truncated && <Callout variant="warning" label="Truncated">
      <p>{truncation(result.truncated)}</p>
    </Callout>}
  </>;
}

function truncation({ spanLimit, checkedTraces, candidateTraces }: NonNullable<SearchResult["truncated"]>) {
  const checked = `${checkedTraces.toLocaleString()}${candidateTraces > checkedTraces ? ` of ${candidateTraces.toLocaleString()}` : ""} traces`;
  if (spanLimit === 0) return `The filters checked the newest ${checked}. Narrow the time range or add filters to check the rest.`;
  return `The newest ${checked} were read, up to ${spanLimit.toLocaleString()} spans. Narrow the time range, add filters or show fewer rows per page to see the rest.`;
}
