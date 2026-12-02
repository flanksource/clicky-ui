import { formatBytes } from "../../lib/format";
import { MetricTile } from "../diagnostics/MetricTile";
import { cpuTone } from "../diagnostics/metric-tone";
import { diskSeries } from "./process-facets";
import { formatCpuPercent, processSeries, subtreeSeries } from "./process-tree";
import { LabeledSparkline } from "./Sparkline";
import type { ProcessNodeRow, ProcessSampleRow } from "./types";

type ProcessResourceMetricsProps = {
  node: ProcessNodeRow;
  nodes: ProcessNodeRow[];
  samples: ProcessSampleRow[];
  includeChildren: boolean;
};

function seriesPeak(values: number[]): number | undefined {
  return values.length > 0 ? Math.max(...values) : undefined;
}

function resourceReadings({ node, nodes, samples, includeChildren }: ProcessResourceMetricsProps) {
  if (!includeChildren) {
    return {
      series: processSeries(samples, node.key),
      cpu: node.cpuPercent,
      rss: node.rssBytes,
      peakCpu: node.peakCpuPercent,
      peakRss: node.peakRssBytes,
    };
  }

  const series = subtreeSeries(nodes, samples, node.key);
  return {
    series,
    cpu: series.latest?.cpu,
    rss: series.latest?.rss,
    peakCpu: seriesPeak(series.cpu),
    peakRss: seriesPeak(series.rss),
  };
}

function formatRss(value: number | undefined): string {
  return value === undefined ? "—" : formatBytes(value);
}

export function ProcessResourceMetrics(props: ProcessResourceMetricsProps) {
  const { series, cpu, rss, peakCpu, peakRss } = resourceReadings(props);
  const { read, write } = diskSeries(props.samples, props.node.key);
  const disk = [
    { label: "Disk read", values: read },
    { label: "Disk write", values: write },
  ].flatMap(({ label, values }) => {
    const latest = values.at(-1);
    return latest === undefined ? [] : [{ label, values, latest }];
  });

  return (
    <>
      <div className="grid grid-cols-2 gap-density-1 sm:grid-cols-4">
        <MetricTile label="CPU" value={formatCpuPercent(cpu)} barPct={Math.min(100, cpu ?? 0)} tone={cpuTone(cpu ?? 0)} />
        <MetricTile label="RSS" value={formatRss(rss)} />
        <MetricTile label="Peak CPU" value={formatCpuPercent(peakCpu)} tone={cpuTone(peakCpu ?? 0)} />
        <MetricTile label="Peak RSS" value={formatRss(peakRss)} />
        {disk.map(({ label, latest }) => <MetricTile key={label} label={label} value={formatBytes(latest)} />)}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-density-2">
        <LabeledSparkline label="CPU %" values={series.cpu} format={formatCpuPercent} />
        <LabeledSparkline label="RSS" values={series.rss} format={formatBytes} />
        {disk.map(({ label, values }) => <LabeledSparkline key={label} label={label} values={values} format={formatBytes} />)}
      </div>
    </>
  );
}
