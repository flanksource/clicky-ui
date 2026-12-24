import { ago, niceStep } from "./result-model";
import { Badge } from "../../Badge";
import { DataTable, type DataTableColumn, type DataTableMenuAction, type DataTableProps } from "../../DataTable";
import { UiFileSpreadsheet, UiJson } from "../../../icons";
import { downloadText } from "../../../jvm/threads/download-text";
import { TagActionsProvider } from "../../cells/TagList";
import { tagActionsFromRecord } from "../../cells/tag-utils";
import { duration, type Modes, type SearchResult, type Summary } from "./api";
import { shortOperation } from "./query";

const startMs = (trace: Summary) => Date.parse(trace.startedAt);
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** How many traces match, newest first; the table pages through them. */
export function ResultSummary({ result }: { result: SearchResult }) {
  return (
    <p className="text-sm text-muted-foreground">
      <span className="font-medium text-foreground">{result.total.toLocaleString()}{result.totalIsMinimum ? "+" : ""}</span> {result.total === 1 && !result.totalIsMinimum ? "trace matches" : "traces match"} · newest first
    </p>
  );
}

/** Each trace by when it started and how long it took, dot size by span count. */
export function Scatter({ traces, onOpen }: { traces: Summary[]; onOpen: (id: string) => void }) {
  const starts = traces.map(startMs);
  const t0 = Math.min(...starts);
  const span = Math.max(...starts) - t0;
  const slowest = Math.max(...traces.map(trace => trace.durationMs)) || 1;
  const step = niceStep(slowest, 4);
  const top = Math.ceil((slowest * 1.05) / step) * step;
  const yTicks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  // Traces that all started together sit mid-axis under one tick.
  const xTicks = span === 0 ? [0.5] : [0, 0.25, 0.5, 0.75, 1];
  const x = (ms: number) => (span === 0 ? 0.5 : (ms - t0) / span);
  return (
    <figure className="rounded-lg border border-border p-density-2" aria-label="Duration over time">
      <figcaption className="mb-1 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Duration over time</span>
        <span>dot size = span count · click to open</span>
      </figcaption>
      <div className="relative ml-[4.5rem] mr-2 mt-3.5 h-[180px]">
        {yTicks.map(y => (
          <div key={y} className="absolute inset-x-0 border-t border-border/60" style={{ bottom: `${(y / top) * 100}%` }}>
            <span className="absolute right-full -translate-y-1/2 whitespace-nowrap pr-1.5 text-xs tabular-nums text-muted-foreground">{y === 0 ? "0" : duration(y)}</span>
          </div>
        ))}
        {traces.map(trace => {
          const size = 6 + Math.log2(trace.spanCount) * 1.6;
          const label = `${shortOperation(trace.operation)}, ${duration(trace.durationMs)}, ${trace.spanCount} spans at ${clock(startMs(trace))}`;
          return (
            <button
              key={trace.traceId}
              type="button"
              aria-label={label}
              title={label}
              onClick={() => onOpen(trace.traceId)}
              className={`absolute -translate-x-1/2 translate-y-1/2 rounded-full opacity-75 hover:ring-2 hover:ring-ring ${trace.errors > 0 ? "bg-destructive" : trace.spanCount > 1 ? "bg-primary" : "bg-muted-foreground"}`}
              style={{ left: `${x(startMs(trace)) * 100}%`, bottom: `${(trace.durationMs / top) * 100}%`, width: size, height: size }}
            />
          );
        })}
      </div>
      <div className="relative ml-[4.5rem] mr-2 mt-1 h-4 text-xs tabular-nums text-muted-foreground">
        {xTicks.map((fraction, i) => (
          <span key={fraction} className={`absolute whitespace-nowrap ${xTicks.length > 1 && i === 0 ? "" : xTicks.length > 1 && i === xTicks.length - 1 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: `${fraction * 100}%` }}>
            {clock(t0 + fraction * span)}
          </span>
        ))}
      </div>
    </figure>
  );
}

const CSV_COLUMNS = ["traceId", "operation", "service", "scope", "startedAt", "durationMs", "spanCount", "errors", "services", "tags", "processTags"] as const;

/** RFC 4180 CSV of the traces; a list cell joins its entries with `;`, a tag cell as `key=value`. */
function tracesCsv(traces: Summary[]): string {
  const cell = (value: unknown) => {
    const text = Array.isArray(value) ? value.join(";")
      : value && typeof value === "object" ? Object.entries(value).map(([key, entry]) => `${key}=${entry}`).join(";")
      : value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [CSV_COLUMNS.join(","), ...traces.map(trace => CSV_COLUMNS.map(column => cell(trace[column])).join(","))].join("\n");
}

/** The column menu's downloads of the listed traces. */
const downloadActions = (traces: Summary[]): DataTableMenuAction[] => [
  { id: "download-json", label: "JSON", icon: UiJson, onSelect: () => downloadText("traces.json", JSON.stringify(traces, null, 2)) },
  { id: "download-csv", label: "CSV", icon: UiFileSpreadsheet, onSelect: () => downloadText("traces.csv", tracesCsv(traces)) },
];

/**
 * The traces, newest first: what ran, in which service and scope, its root span's tags, when, how long against the
 * slowest, and its span count. The root's process tags are a column the menu reveals. Given `attributeFilter`, including
 * or excluding a tag filters the search by that `key=value`, beside the attributes it already filters by.
 */
export function ResultTable({ traces, href, onOpen, now, attributeFilter, tableProps = {} }: {
  traces: Summary[]; href: (id: string) => string; onOpen: (id: string) => void; now: number;
  attributeFilter?: { attributes: Modes; onChange: (attributes: Modes) => void };
  tableProps?: Pick<DataTableProps<Summary>, "externalFilters" | "externalSearch" | "externalTimeRange" | "pagination" | "infinite" | "loading">;
}) {
  const slowest = Math.max(1, ...traces.map(trace => trace.durationMs));
  const columns: DataTableColumn<Summary>[] = [
    {
      key: "operation",
      label: "Trace",
      grow: true,
      minWidth: 320,
      render: (_, trace) => (
        <span className="flex min-w-0 items-center gap-2" title={trace.operation}>
          <span className="shrink-0 font-medium">{shortOperation(trace.operation) || trace.traceId}</span>
          <code className="text-xs text-muted-foreground">{trace.traceId.slice(0, 8)}</code>
          {trace.services.length > 1 && <span className="truncate text-xs text-muted-foreground">{trace.services.join(" → ")}</span>}
          {trace.errors > 0 && <Badge size="sm" tone="danger" variant="soft">{trace.errors} {trace.errors === 1 ? "error" : "errors"}</Badge>}
        </span>
      ),
    },
    { key: "service", label: "Service" },
    { key: "scope", label: "Scope" },
    { key: "tags", label: "Tags", kind: "tags", minWidth: 240 },
    { key: "processTags", label: "Process tags", kind: "tags", minWidth: 240 },
    {
      key: "startedAt",
      label: "Started",
      render: (_, trace) => <span className="whitespace-nowrap tabular-nums">{clock(startMs(trace))} <span className="text-muted-foreground">{ago(now - startMs(trace))}</span></span>,
    },
    {
      key: "durationMs",
      label: "Duration",
      render: (_, trace) => (
        <span className="flex items-center gap-2">
          <span className="relative h-1.5 w-24 rounded-full bg-muted">
            <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${(trace.durationMs / slowest) * 100}%` }} />
          </span>
          <span className="tabular-nums">{duration(trace.durationMs)}</span>
        </span>
      ),
    },
    { key: "spanCount", label: "Spans", align: "right" },
  ];
  const table = (
      <DataTable
        {...tableProps}
        data={traces}
        columns={columns}
        defaultHiddenColumns={["processTags"]}
        menuActions={downloadActions(traces)}
        getRowId={trace => trace.traceId}
        autoFilter={false}
        getRowHref={trace => href(trace.traceId)}
        onRowClick={trace => onOpen(trace.traceId)}
        emptyMessage="No traces match. Widen the time range, clear the duration or attribute filters, or show single-span traces."
      />
  );
  return (
    <div className="flex min-h-[28rem] min-w-0 flex-1 flex-col">
      {attributeFilter
        ? <TagActionsProvider value={tagActionsFromRecord(attributeFilter.attributes, attributeFilter.onChange)}>{table}</TagActionsProvider>
        : table}
    </div>
  );
}
