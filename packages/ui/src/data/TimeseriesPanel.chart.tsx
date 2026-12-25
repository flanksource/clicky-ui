// The only module that imports recharts. TimeseriesPanel loads it with `import()`, so importing
// the library does not pull recharts in until a chart is actually drawn.
import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  DefaultTooltipContent,
  type DefaultTooltipContentProps,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { resolveCssColor } from "../lib/color";
import { formatUnit } from "../lib/format";
import { assignAxes } from "./TimeseriesPanel.axes";
import { formatReading, referenceColor } from "./TimeseriesPanel.readout";
import { splitGapRuns } from "./TimeseriesPanel.segments";
import type { MergedRow, ResolvedSeries, TimeseriesReferenceLine } from "./TimeseriesPanel.model";

export type ChartVariant = "area" | "line" | "stacked";

export type TimeseriesChartProps = {
  rows: MergedRow[];
  series: ResolvedSeries[];
  variant: ChartVariant;
  unit: string | undefined;
  showZeroLine: boolean;
  referenceLines: TimeseriesReferenceLine[];
};

function formatClock(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function TimeseriesChart({
  rows,
  series,
  variant,
  unit,
  showZeroLine,
  referenceLines,
}: TimeseriesChartProps) {
  const stacked = variant === "stacked";
  // A series with an explicit gap is drawn as one line per run (see splitGapRuns); the rest as one.
  const { rows: plotRows, plots } = useMemo(() => splitGapRuns(series, rows), [series, rows]);
  // recharts needs a CSS color value; a series may carry a Tailwind class.
  const strokeOf = (s: ResolvedSeries) => resolveCssColor(s.color);
  // Distinct units map to a left and (when present) right axis; each series draws
  // against the axis for its unit so mixed-unit panels keep independent scales.
  const { axes: yAxes, axisOfKey } = useMemo(() => assignAxes(series), [series]);
  const axisOf = (key: string): "left" | "right" => axisOfKey.get(key) ?? "left";
  // A reference line draws against the axis formatting its unit, else the left.
  const axisOfUnit = (u: string | undefined): "left" | "right" =>
    yAxes.find((ax) => ax.unit === u)?.id ?? "left";
  const axes = (
    <>
      <CartesianGrid strokeOpacity={0.12} vertical={false} />
      <XAxis
        dataKey="at"
        tickFormatter={formatClock}
        tick={{ fontSize: 10 }}
        stroke="currentColor"
        strokeOpacity={0.35}
        minTickGap={32}
      />
      {yAxes.map((ax) => (
        <YAxis
          key={ax.id}
          yAxisId={ax.id}
          orientation={ax.orientation}
          tick={{ fontSize: 10 }}
          stroke="currentColor"
          strokeOpacity={0.35}
          width={40}
          tickFormatter={(v: number) => formatUnit(Math.abs(v), ax.unit)}
        />
      ))}
      {/* filterNull off keeps the tooltip alive at a gap, where every run of a gapped series has no
          value; SeriesTooltip then reads the row itself, so a gap says "no data". */}
      <Tooltip
        filterNull={false}
        content={<SeriesTooltip rows={rows} series={series} unit={unit} />}
        labelFormatter={(label) => formatClock(String(label))}
        contentStyle={{ fontSize: 12 }}
      />
      {showZeroLine ? (
        <ReferenceLine yAxisId="left" y={0} stroke="currentColor" strokeOpacity={0.35} />
      ) : null}
      {referenceLines.map((ref, i) => (
        <ReferenceLine
          key={`ref-${i}`}
          yAxisId={axisOfUnit(ref.unit ?? unit)}
          y={ref.value}
          stroke={referenceColor(ref)}
          strokeDasharray="4 4"
          ifOverflow="extendDomain"
        />
      ))}
    </>
  );

  return (
    <ResponsiveContainer width="100%" height="100%">
      {variant === "line" ? (
        <LineChart data={plotRows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          {axes}
          {plots.map(({ dataKey, series: s, isolatedSample }) => (
            <Line
              key={dataKey}
              yAxisId={axisOf(s.key)}
              type="monotone"
              dataKey={dataKey}
              name={s.key}
              stroke={strokeOf(s)}
              strokeWidth={2}
              dot={isolatedSample ? isolatedDot(strokeOf(s)) : false}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      ) : (
        <AreaChart data={plotRows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          {axes}
          {plots.map(({ dataKey, series: s, isolatedSample }) => (
            <Area
              key={dataKey}
              yAxisId={axisOf(s.key)}
              type="monotone"
              dataKey={dataKey}
              name={s.key}
              stroke={strokeOf(s)}
              fill={strokeOf(s)}
              {...(stacked ? { stackId: `stack-${axisOf(s.key)}` } : {})}
              fillOpacity={stacked ? 0.7 : 0.12}
              strokeWidth={stacked ? 0 : 2}
              dot={isolatedSample ? isolatedDot(strokeOf(s)) : false}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      )}
    </ResponsiveContainer>
  );
}

/** A lone sample between two gaps has no line to carry it, so it is drawn as a dot. */
const isolatedDot = (color: string) => ({ r: 2.5, fill: color, stroke: color });

type SeriesTooltipProps = {
  rows: MergedRow[];
  series: ResolvedSeries[];
  unit: string | undefined;
} & Pick<DefaultTooltipContentProps, "label" | "labelFormatter" | "contentStyle">;

/**
 * Tooltip body read from the merged row at the hovered time, not from recharts' payload: a gapped
 * series is drawn as several runs, none of which has a value at the gap, yet the gap must say
 * "no data". Series that simply have no row at this time (undefined) are left out, as before.
 */
function SeriesTooltip({ rows, series, unit, ...rest }: SeriesTooltipProps) {
  const row = rows.find((candidate) => candidate.at === rest.label);
  const payload = series.flatMap((s) => {
    const value = row?.[s.key];
    if (value === undefined || typeof value === "string") return [];
    return [{ name: s.label, value: formatReading(value, s.unit ?? unit), color: resolveCssColor(s.color), dataKey: s.key, graphicalItemId: s.key }];
  });
  return <DefaultTooltipContent {...rest} payload={payload} />;
}
