import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchCacheResource } from "../hooks/use-cache-resource";
import { JsonView } from "../data/JsonView";
import { Button } from "../components/button";
import { DataTable, type DataTableColumn } from "../data/DataTable";
import { ProgressBar } from "../data/ProgressBar";
import { formatBytes, formatShort } from "../lib/format";
import { formatLatency } from "./formatLatency";

type Tier = {
  disabled?: boolean;
  tier: string;
  entries: number;
  bytes: number;
  truncated?: boolean;
  hits: number;
  attempts: number;
  hitRate: number;
  meanMs: number;
};

type Scope = {
  scope: string;
  tiers: Tier[];
  hitRate: number;
  source: number;
  misses: number;
  queries: Record<"l0" | "index" | "partial" | "source", number>;
};

export type CacheResource = { resource: string; scopes: Scope[] | null };

const levels = ["L0", "L1", "L2"] as const;
const colors = { L0: "bg-emerald-500", L1: "bg-sky-500", L2: "bg-indigo-500" };
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
const exact = new Intl.NumberFormat("en-US");
type Row = { id: string; resource: string; scope: string; stats?: Scope; status?: string };

function TierCell({ tier, level }: { tier: Tier | undefined; level: keyof typeof colors }) {
  if (!tier) return <span className="text-muted-foreground">—</span>;
  if (tier.disabled) return <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">Off</span>;
  const hasStorage = tier.entries > 0 || tier.bytes > 0;
  if (!hasStorage && !tier.attempts) return <span className="text-xs text-muted-foreground">{tier.truncated ? "—" : "Empty"}</span>;
  const prefix = tier.truncated ? "≥ " : "";
  return (
    <div className="space-y-1 text-xs tabular-nums">
      {hasStorage && (
        <div className="flex items-center justify-between gap-2" title={tier.truncated ? "Lower bound from sampled records" : undefined}>
          {tier.bytes > 0 && <span className="font-medium text-foreground">{prefix + formatBytes(tier.bytes)}</span>}
          {tier.entries > 0 && (
            <span className="text-muted-foreground">
              {prefix + formatShort(tier.entries)} {tier.entries === 1 ? "entry" : "entries"}
            </span>
          )}
        </div>
      )}
      {tier.attempts > 0 && (
        <div className="flex items-center gap-2" title={exact.format(tier.hits) + " hits from " + exact.format(tier.attempts) + " gets"}>
          <ProgressBar
            label={tier.tier + " hit rate"}
            height="h-1.5"
            className="min-w-8 flex-1"
            total={tier.attempts}
            segments={[{ count: tier.hits, label: "hits", color: colors[level] }]}
          />
          {tier.hits > 0 ? (
            <>
              <span>{percent.format(tier.hitRate)}</span>
              <span className="text-muted-foreground" title="Mean hit latency">
                {formatLatency(tier.meanMs)}
              </span>
            </>
          ) : (
            <span>{formatShort(tier.attempts)} {tier.attempts === 1 ? "miss" : "misses"}</span>
          )}
        </div>
      )}
    </div>
  );
}

function gets(stats: Scope) {
  return stats.source + stats.misses + stats.tiers.reduce((sum, t) => sum + t.hits, 0);
}

function Overall({ stats }: { stats: Scope }) {
  const total = gets(stats);
  if (!total) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="space-y-1.5 text-xs tabular-nums">
      <div className="flex justify-between gap-2">
        <strong>{percent.format(stats.hitRate)}</strong>
        <span className="text-muted-foreground">
          {formatShort(total)} {total === 1 ? "get" : "gets"}
        </span>
      </div>
      <ProgressBar
        label="Overall hit rate"
        height="h-1.5"
        total={total}
        segments={levels.map((level) => ({
          count: stats.tiers.find((t) => t.tier === level)?.hits ?? 0,
          label: level + " hits",
          color: colors[level],
        }))}
      />
    </div>
  );
}

const columns: DataTableColumn<Row>[] = [
  {
    key: "resource",
    label: "Cache",
    minWidth: 145,
    grow: true,
    accessor: (row) => row.resource + " " + row.scope,
    render: (_, row) => (
      <div className="text-xs">
        <div className="font-semibold">{row.resource}</div>
        {(row.status || row.scope) && (
          <div className="max-w-48 truncate text-muted-foreground" title={row.scope}>
            {row.status ?? (row.scope.length > 24 ? row.scope.slice(0, 8) + "…" + row.scope.slice(-8) : row.scope)}
          </div>
        )}
      </div>
    ),
  },
  ...levels.map(
    (level): DataTableColumn<Row> => ({
      key: level,
      label: (
        <span className="inline-flex items-center gap-1.5" title="Encoded size, entries, hit rate and mean hit latency">
          <span className={"size-2 rounded-full " + colors[level]} />
          {level}
        </span>
      ),
      minWidth: 182,
      grow: true,
      accessor: (row) => row.stats?.tiers.find((t) => t.tier === level)?.bytes,
      render: (_, row) => <TierCell level={level} tier={row.stats?.tiers.find((t) => t.tier === level)} />,
    }),
  ),
  {
    key: "hitRate",
    label: "Overall hit rate",
    minWidth: 142,
    accessor: (row) => (row.stats && gets(row.stats) ? row.stats.hitRate : undefined),
    render: (_, row) => (row.stats ? <Overall stats={row.stats} /> : "—"),
  },
  {
    key: "queries",
    label: "Queries",
    align: "right",
    minWidth: 105,
    accessor: (row) => (row.stats ? Object.values(row.stats.queries).reduce((a, b) => a + b, 0) : undefined),
    render: (value, { stats }) =>
      !stats || typeof value !== "number" ? (
        "—"
      ) : (
        <div className="space-y-1.5 text-xs tabular-nums">
          <span>{formatShort(value)}</span>
          <ProgressBar
            label="Query breakdown"
            height="h-1.5"
            total={value}
            segments={[
              { label: "L0", count: stats.queries.l0, color: colors.L0 },
              { label: "index", count: stats.queries.index, color: "bg-teal-500" },
              { label: "partial", count: stats.queries.partial, color: "bg-amber-500" },
              { label: "source", count: stats.queries.source, color: "bg-orange-500" },
            ]}
          />
        </div>
      ),
  },
];

function Details({ stats }: { stats: Scope }) {
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-2 px-3 py-2 text-xs tabular-nums">
      <table className="text-right [&_td]:px-3 [&_th]:px-3">
        <thead className="text-muted-foreground">
          <tr>
            {["Tier", "Entries", "Encoded size", "Hits", "Gets", "Mean hit"].map((label) => (
              <th key={label}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {levels.map((level) => {
            const t = stats.tiers.find((item) => item.tier === level);
            if (!t || t.disabled) return null;
            const prefix = t.truncated ? "≥ " : "";
            return (
              <tr key={level}>
                <th>{level}</th>
                <td>
                  {prefix}
                  {exact.format(t.entries)}
                </td>
                <td>
                  {prefix}
                  {exact.format(t.bytes)} B
                </td>
                <td>{exact.format(t.hits)}</td>
                <td>{exact.format(t.attempts)}</td>
                <td>{t.hits ? formatLatency(t.meanMs) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="space-y-1">
        <p className="font-medium">{stats.scope || "Default"}</p>
        <p>
          Source reads {exact.format(stats.source)} · Misses {exact.format(stats.misses)}
        </p>
        <p>
          Queries · L0 {exact.format(stats.queries.l0)} · Index {exact.format(stats.queries.index)} · Partial{" "}
          {exact.format(stats.queries.partial)} · Source {exact.format(stats.queries.source)}
        </p>
      </div>
    </div>
  );
}

function CacheContents({ base, resource }: { base: string; resource: string }) {
  const [offset, setOffset] = useState(0);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["clicky-devtools", "contents", base, resource, offset],
    queryFn: ({ signal }) => fetchCacheResource<unknown>({ base, resource, params: { limit: "20", offset: String(offset) }, signal }),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const end = offset + (data?.rows.length ?? 0);
  return (
    <section aria-label={resource + " contents"} className="space-y-2 border-t border-border p-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <strong>Cache contents</strong>
        <span className="mr-auto text-muted-foreground">All accessible scopes</span>
        {data && data.rows.length > 0 && <span>{offset + 1}–{end} of {data.total}</span>}
        <Button size="sm" variant="outline" disabled={isFetching} onClick={() => void refetch()}>Reload</Button>
        <Button size="sm" variant="outline" disabled={!offset || isFetching} onClick={() => setOffset(Math.max(0, offset - 20))}>Previous</Button>
        <Button size="sm" variant="outline" disabled={!data || isFetching || !data.rows.length || end >= data.total} onClick={() => setOffset(end)}>Next</Button>
      </div>
      {error ? <p role="alert">{error.message}</p> : !data ? <p role="status">Loading records…</p> : data.rows.length ? (
        <div className="max-h-96 overflow-auto"><JsonView key={offset} data={data.rows} format="json" density="compact" /></div>
      ) : <p>No records on this page.</p>}
    </section>
  );
}

export type CacheContentsOptions = { contentsBase?: ((resource: string) => string | undefined) | undefined };
type Props = CacheContentsOptions & { resources: CacheResource[] | undefined; refreshing: boolean; refresh: () => void };
export function CacheTable({ resources, refreshing, refresh, contentsBase }: Props) {
  const [selected, setSelected] = useState("");
  const visible = selected ? resources?.filter((item) => item.resource === selected) : resources;
  const rows =
    visible?.flatMap<Row>(({ resource, scopes }) => {
      if (!scopes?.length) return [{ resource, id: resource, scope: "", status: scopes ? "No active scopes" : "Tier metrics unavailable" }];
      return scopes.map((stats) => ({
        id: JSON.stringify([resource, stats.scope]),
        resource,
        scope: scopes.length > 1 ? stats.scope || "Default" : "",
        stats,
      }));
    }) ?? [];
  return (
    <DataTable<Row>
      showGlobalFilter
      globalFilterPlaceholder="Search caches…"
      filterBarProps={{
        leading: (
          <label className="ml-2 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="sr-only">Registry</span>
            <select
              className="max-w-48 rounded border border-border bg-background p-1 text-foreground"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
            >
              <option value="">All caches ({resources?.length ?? 0})</option>
              {resources?.map(({ resource }) => (
                <option key={resource} value={resource}>
                  {resource}
                </option>
              ))}
            </select>
          </label>
        ),
        trailing: (
          <Button size="sm" variant="outline" disabled={refreshing} onClick={refresh}>
            {refreshing ? "Loading…" : "Refresh"}
          </Button>
        ),
      }}
      data={rows}
      columns={columns}
      density="compact"
      emptyMessage={refreshing ? "Loading caches…" : resources?.length ? "No matching caches" : "No registered caches"}
      isRowClickable={(row) => !!row.stats}
      renderExpandedRow={({ stats, resource, id }) => {
        if (!stats) return null;
        const base = contentsBase?.(resource);
        return (
          <>
            <Details stats={stats} />
            {base ? <CacheContents key={id} base={base} resource={resource} /> : contentsBase && (
              <p className="px-3 py-2 text-xs text-muted-foreground">Only statistics are available for this cache.</p>
            )}
          </>
        );
      }}
    />
  );
}
