import { useMemo, useState } from "react";
import { Loading } from "../components/loading";
import { cn } from "../lib/utils";
import { resolveCssColor } from "../lib/color";
import { formatUnit } from "../lib/format";
import { Modal } from "../overlay/Modal";
import { ProgressBar, type ProgressSegment } from "./ProgressBar";
import { UiFullscreen } from "../icons";
import { Icon, type StaticIconComponent } from "./Icon";
import { latestReading } from "./TimeseriesPanel.axes";
import type { TimeseriesChartProps } from "./TimeseriesPanel.chart";
import { formatReading, NO_DATA_LABEL, referenceColor } from "./TimeseriesPanel.readout";
import { lazyModule, useLazyModule } from "./lazy-module";
import {
  expandServedSeries,
  mergeSeries,
  resolveBreakdown,
  resolveSeries,
  type BreakdownItem,
  type MergedRow,
  type ResolvedSeries,
  type TimeseriesPanelProps,
  type TimeseriesReferenceLine,
} from "./TimeseriesPanel.model";
import { defaultTimeseriesFetcher, useTimeseriesQueries } from "./timeseries-query";

export type { AxisAssignment, AxisOrientation, AxisSpec } from "./TimeseriesPanel.axes";
export type {
  BreakdownItem,
  DisplaySeries,
  MergedRow,
  ResolvedSeries,
  SeriesLoadContext,
  SeriesLoader,
  TimeseriesPanelProps,
  TimeseriesPoint,
  TimeseriesReferenceLine,
  TimeseriesResponse,
  TimeseriesSeries,
  TimeseriesServerSeries,
} from "./TimeseriesPanel.model";

// recharts is megabytes of code that only a drawn chart needs.
const chartModule = lazyModule("the chart library", () => import("./TimeseriesPanel.chart"));

export function TimeseriesPanel(props: TimeseriesPanelProps) {
  const {
    title,
    icon,
    unit,
    range = "1h",
    refreshMs = 5000,
    height = 160,
    variant = "area",
    expandable = true,
    total,
    referenceLines,
    fetcher = defaultTimeseriesFetcher,
    className,
  } = props;
  const isBreakdown = variant === "breakdown";
  // The inline chart (non-breakdown only) and the expand modal both need a
  // time-series variant; breakdown has no inline chart and expands to "area".
  const chartVariant: ChartVariant = isBreakdown ? "area" : variant;
  const expandVariant = props.expandVariant ?? chartVariant;

  const [expanded, setExpanded] = useState(false);

  const requested = useMemo(() => resolveSeries(props), [props]);
  const results = useTimeseriesQueries(
    requested.map((s) => ({ id: s.key, load: s.load })),
    { baseUrl: props.baseUrl ?? "", range, refreshMs, fetcher },
  );
  const refs = referenceLines ?? [];

  const error = results.find((r) => r.error)?.error ?? null;
  const isError = error !== null;
  const isLoading = results.some((r) => r.isLoading) && results.every((r) => !r.series);
  const served = results.map((r) => r.series);
  const { series, points } = useMemo(() => expandServedSeries(props, served), [props, served]);
  const rows = useMemo(() => mergeSeries(series, points), [series, points]);
  const hasMirrored = series.some((s) => s.transform);
  const breakdown = useMemo(
    () => (isBreakdown ? resolveBreakdown(series, rows, total) : null),
    [isBreakdown, series, rows, total],
  );

  // Breakdown renders instantly from `current`; the modal still needs polled
  // history. Other variants gate on having ≥2 points to draw a line.
  const canExpand = expandable && rows.length >= 2;

  return (
    <div className={cn("flex flex-col rounded-lg border border-border bg-card p-3", className)}>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          {icon ? <PanelIcon icon={icon} /> : null}
          <span className="truncate font-medium text-foreground">{title}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5">
          {breakdown ? (
            <BreakdownReadout total={breakdown.total} unit={unit} items={breakdown.items} />
          ) : (
            <LatestReadout series={series} rows={rows} />
          )}
          {canExpand ? (
            <button
              type="button"
              aria-label="Expand chart"
              onClick={() => setExpanded(true)}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              <Icon icon={UiFullscreen} width={14} height={14} />
            </button>
          ) : null}
        </span>
      </div>
      <div className="mt-2" style={breakdown ? undefined : { height }}>
        {error ? (
          <PanelMessage>{error.message || "Failed to load metric"}</PanelMessage>
        ) : breakdown ? (
          <BreakdownView total={breakdown.total} unit={unit} items={breakdown.items} />
        ) : isLoading ? (
          <PanelMessage>Loading…</PanelMessage>
        ) : rows.length < 2 ? (
          <PanelMessage>Collecting data…</PanelMessage>
        ) : (
          <Chart
            rows={rows}
            series={series}
            variant={chartVariant}
            unit={unit}
            showZeroLine={hasMirrored}
            referenceLines={refs}
          />
        )}
      </div>
      {!breakdown && !isError && !isLoading && rows.length >= 2 && series.length + refs.length > 1 ? (
        <ChartLegend series={series} rows={rows} referenceLines={refs} unit={unit} />
      ) : null}
      {canExpand ? (
        <Modal open={expanded} onClose={() => setExpanded(false)} title={title} size="xl">
          <div style={{ height: 360 }}>
            <Chart
              rows={rows}
              series={series}
              variant={expandVariant}
              unit={unit}
              showZeroLine={hasMirrored}
              referenceLines={refs}
            />
          </div>
          {series.length + refs.length > 1 ? (
            <ChartLegend series={series} rows={rows} referenceLines={refs} unit={unit} />
          ) : null}
        </Modal>
      ) : null}
    </div>
  );
}

type ChartVariant = TimeseriesChartProps["variant"];

/** The chart, once recharts has arrived; until then a loader filling the height already reserved. */
function Chart(props: TimeseriesChartProps) {
  const { module: chart, error } = useLazyModule(chartModule);
  if (error) return <PanelMessage>{error.message}</PanelMessage>;
  if (!chart) return <Loading variant="centered" className="min-h-0" />;
  return <chart.TimeseriesChart {...props} />;
}

/**
 * Header readout for a single-series panel: the latest value, formatted with the
 * series' unit. Multi-series panels render the per-series values in {@link ChartLegend}
 * below the chart instead, so this returns null for them to avoid overlapping the title.
 */
function LatestReadout({ series, rows }: { series: ResolvedSeries[]; rows: MergedRow[] }) {
  const only = series.length === 1 ? series[0] : undefined;
  if (!only) return null;
  const v = latestReading(rows, only.key);
  if (v === undefined) return null;
  return <span className="tabular-nums">{formatReading(v, only.unit)}</span>;
}

/**
 * Wrapping color-keyed legend for the time-series variants: dot + label + latest
 * value, then each reference line with its fixed value.
 */
function ChartLegend({
  series,
  rows,
  referenceLines,
  unit,
}: {
  series: ResolvedSeries[];
  rows: MergedRow[];
  referenceLines: TimeseriesReferenceLine[];
  unit: string | undefined;
}) {
  return (
    <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {series.map((s) => {
        const v = latestReading(rows, s.key);
        return (
          <li key={s.key} className="inline-flex min-w-0 items-center gap-1.5">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: resolveCssColor(s.color) }}
              aria-hidden
            />
            <span className="truncate text-foreground">{s.label}</span>
            {v !== undefined ? (
              <span className="tabular-nums">{formatReading(v, s.unit)}</span>
            ) : null}
          </li>
        );
      })}
      {referenceLines.map((ref, i) => (
        <li key={`ref-${i}`} className="inline-flex min-w-0 items-center gap-1.5">
          <span
            className="h-0.5 w-2.5 shrink-0"
            style={{ backgroundColor: referenceColor(ref) }}
            aria-hidden
          />
          <span className="truncate text-foreground">{ref.label}</span>
          <span className="tabular-nums">{formatUnit(ref.value, ref.unit ?? unit)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Breakdown header readout: `used / total · pct%`, where used is the sum of segments. */
function BreakdownReadout({
  total,
  unit,
  items,
}: {
  total: number;
  unit: string | undefined;
  items: BreakdownItem[];
}) {
  const used = items.reduce((acc, it) => acc + (it.value ?? 0), 0);
  const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
  return (
    <span className="font-mono tabular-nums">
      {formatUnit(used, unit)} / {formatUnit(total, unit)} · {pct.toFixed(0)}%
    </span>
  );
}

/** Instantaneous stacked bar + legend list. The expand button (in the panel header) opens the graph. */
function BreakdownView({
  total,
  unit,
  items,
}: {
  total: number;
  unit: string | undefined;
  items: BreakdownItem[];
}) {
  const segments: ProgressSegment[] = items.map((it) => ({
    count: it.value ?? 0,
    color: it.color,
    label: it.label,
  }));
  return (
    <div className="flex flex-col gap-2">
      <ProgressBar segments={segments} total={total > 0 ? total : 1} height="h-3" />
      {items.length > 0 ? (
        <ul className="grid grid-cols-1 gap-y-1 text-xs">
          {items.map((it) => (
            <li key={it.key} className="flex items-center gap-2">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: resolveCssColor(it.color) }}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">
                {it.label}
              </span>
              <span className="font-mono tabular-nums text-foreground">
                {it.value === null ? NO_DATA_LABEL : formatUnit(it.value, it.unit ?? unit)}
              </span>
              <span className="w-10 text-right font-mono tabular-nums text-muted-foreground">
                {it.value === null ? "" : `${it.percent.toFixed(0)}%`}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function PanelMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
      {children}
    </div>
  );
}

function PanelIcon({ icon }: { icon: string | StaticIconComponent }) {
  if (typeof icon === "string") {
    return <Icon name={icon} width={16} height={16} className="text-muted-foreground" />;
  }
  return <Icon icon={icon} width={16} height={16} className="text-muted-foreground" />;
}
