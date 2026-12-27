import { ago, clock, startMs } from "./result-model";
import type { CellFilterChange } from "../../cells/CellFilterActions";
import { Badge } from "../../Badge";
import { DataTable, type DataTableColumn, type DataTableProps } from "../../DataTable";
import { TagActionsProvider, TagList } from "../../cells/TagList";
import { normalizeTags, tagActionsFromRecord, type TagsValue } from "../../cells/tag-utils";
import { duration, type ModeFilter, type SpanFilter, type Summary } from "./api";
import { shortOperation } from "./query";

/** Tags with their keys, which a compact table would otherwise drop: a value such as true says nothing alone. */
const renderTags = (value: unknown) => <TagList tags={normalizeTags(value as TagsValue)} compact={false} />;

/** The search's filter on a trace's scope, which spans keep as an attribute, if this one does. */
const scopeFilter = ({ scope, tags }: Summary) => {
  const key = scope && ["otel.scope.name", "otel.library.name"].find(key => tags?.[key] === scope);
  return key ? `${key}=${scope}` : undefined;
};

/**
 * The traces, newest first: what ran, when, how long against the slowest, its span count, in which service and
 * scope, and its root span's tags. The root's process tags are a column the menu reveals. Given `filter`, including or
 * excluding an operation, service, scope or tag filters the search by it, beside what it already filters by.
 */
export function ResultTable({ traces, href, onOpen, now, filter, tableProps = {} }: {
  traces: Summary[]; href: (id: string) => string; onOpen?: (id: string) => void; now: number;
  filter?: { value: SpanFilter; onChange: (next: SpanFilter) => void };
  tableProps?: Pick<DataTableProps<Summary>, "externalFilters" | "externalSearch" | "externalTimeRange" | "filterBarProps" | "toolbarPanel" | "scrollContainerRef" | "virtualize" | "infinite" | "loading" | "error" | "emptyMessage" | "scrollContainerClassName" | "menuActions">;
}) {
  const slowest = traces.reduce((max, trace) => Math.max(max, trace.durationMs), 1);
  const columns: DataTableColumn<Summary>[] = [
    {
      key: "startedAt",
      label: "Started",
      widthChars: 21,
      render: (_, trace) => <span className="whitespace-nowrap tabular-nums">{clock(startMs(trace))} <span className="text-muted-foreground">{ago(now - startMs(trace))}</span></span>,
    },
    {
      key: "operation",
      label: "Trace",
      listRole: "title",
      ...(filter ? { filterKey: "operations" } : {}),
      grow: true,
      minWidth: 320,
      render: (_, trace) => (
        <span className="flex min-w-0 items-center gap-2" title={trace.operation}>
          <span className="shrink-0 font-medium">{shortOperation(trace.operation) || trace.traceId}</span>
          {trace.services.length > 1 && <span className="truncate text-xs text-muted-foreground">{trace.services.join(" → ")}</span>}
          {trace.errors > 0 && <Badge size="sm" tone="danger" variant="soft">{trace.errors} {trace.errors === 1 ? "error" : "errors"}</Badge>}
        </span>
      ),
    },
    {
      key: "durationMs",
      label: "Duration",
      widthChars: 21,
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
    { key: "service", label: "Service", ...(filter ? { filterKey: "services" } : {}) },
    { key: "scope", label: "Scope", ...(filter ? { filterKey: "attributes", serverFilterValue: (_: unknown, trace: Summary) => scopeFilter(trace) } : {}) },
    { key: "tags", label: "Tags", kind: "tags", minWidth: 240, render: renderTags },
    { key: "processTags", label: "Process tags", kind: "tags", minWidth: 240, render: renderTags },
  ];
  const table = (
      <DataTable
        emptyMessage="No traces match. Widen the time range, clear the duration or attribute filters, or show single-span traces."
        defaultDensity="compact"
        {...tableProps}
        {...(filter ? {
          cellFilters: { operations: filter.value.operations ?? {}, services: filter.value.services ?? {}, attributes: filter.value.attributes ?? {} },
          onCellFilterChange: ({ key, value, mode }: CellFilterChange) => {
            const { [value]: _, ...rest } = filter.value[key as ModeFilter] ?? {};
            filter.onChange({ [key]: mode ? { ...rest, [value]: mode } : rest });
          },
        } : {})}
        data={traces}
        columns={columns}
        defaultHiddenColumns={["processTags"]}
        getRowId={trace => trace.traceId}
        autoFilter={false}
        getRowHref={trace => href(trace.traceId)}
        {...(onOpen ? { onRowClick: (trace: Summary) => onOpen(trace.traceId) } : {})}
      />
  );
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {filter
        ? <TagActionsProvider value={tagActionsFromRecord(filter.value.attributes ?? {}, attributes => filter.onChange({ attributes }))}>{table}</TagActionsProvider>
        : table}
    </div>
  );
}
