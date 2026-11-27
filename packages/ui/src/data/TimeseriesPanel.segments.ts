import type { MergedRow, ResolvedSeries } from "./TimeseriesPanel.model";
import { seriesHasGap } from "./TimeseriesPanel.axes";

/** One line or area the chart draws: a whole series, or one contiguous run of a series that has gaps. */
export interface PlotSeries {
  /** The row key this plot reads; a run's own key when its series was split. */
  dataKey: string;
  /** The series this plot belongs to: legend entry, color, axis and stack group are the series'. */
  series: ResolvedSeries;
  /** A run of exactly one sample draws no line, so the chart marks it with a dot. */
  isolatedSample: boolean;
}

const runKey = (seriesKey: string, run: number) => `${seriesKey}::run${run}`;

/**
 * Turns merged rows into what recharts draws, keeping an explicit gap (`null`) visible without
 * touching how rows that merely lack a series' key (another series' timestamps) are bridged.
 *
 * Recharts' `connectNulls` cannot tell the two apart: off, it breaks a series at every row that does
 * not carry it, and with interleaved timestamps nothing is left to draw. So a series that has an
 * explicit null is split into runs, the samples between its gaps, each under its own row key and
 * drawn as its own line with bridging on; no run spans a gap, and a gap is never bridged. A series
 * without a null is returned as is. A leading, trailing or only gap just produces fewer runs, and a
 * series that is all gaps produces none. Rows are copied only to add run keys; the series' own key,
 * with its nulls, stays on every row for the tooltip and the legend.
 */
export function splitGapRuns(series: ResolvedSeries[], rows: MergedRow[]): { rows: MergedRow[]; plots: PlotSeries[] } {
  const gapped = series.filter((s) => seriesHasGap(rows, s.key));
  if (gapped.length === 0) {
    return { rows, plots: series.map((s) => ({ dataKey: s.key, series: s, isolatedSample: false })) };
  }
  const withRuns = rows.map((row) => ({ ...row }));
  const plots: PlotSeries[] = [];
  for (const s of series) {
    if (!gapped.includes(s)) {
      plots.push({ dataKey: s.key, series: s, isolatedSample: false });
      continue;
    }
    const counts: number[] = [];
    let run = 0;
    let samplesInRun = 0;
    for (const row of withRuns) {
      const value = row[s.key];
      if (value === null) {
        if (samplesInRun > 0) {
          counts.push(samplesInRun);
          run++;
          samplesInRun = 0;
        }
      } else if (typeof value === "number") {
        row[runKey(s.key, run)] = value;
        samplesInRun++;
      }
    }
    if (samplesInRun > 0) counts.push(samplesInRun);
    counts.forEach((count, i) => plots.push({ dataKey: runKey(s.key, i), series: s, isolatedSample: count === 1 }));
  }
  return { rows: withRuns, plots };
}
