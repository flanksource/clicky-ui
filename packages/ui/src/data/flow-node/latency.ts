/** Request latency in milliseconds. */
export interface Latency {
  avg: number;
  p95: number;
  max: number;
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Logarithmic ladder of latency bar ends: a bar ends at the smallest step that holds its average. */
export const LATENCY_SCALE_MAXES = [100, SECOND, 10 * SECOND, MINUTE, 10 * MINUTE, HOUR, 8 * HOUR, DAY] as const;

/** A duration in its largest whole unit, to at most one decimal: 210ms, 1.9s, 2.5m, 8h, 1d. */
export function formatMs(ms: number): string {
  const units = [[DAY, "d"], [HOUR, "h"], [MINUTE, "m"], [SECOND, "s"]] as const;
  const unit = units.find(([size]) => ms >= size);
  return unit ? `${Number((ms / unit[0]).toFixed(1))}${unit[1]}` : `${ms}ms`;
}

/** The smallest scale step that holds `ms`; throws past the largest step (1d). */
export function latencyScaleMax(ms: number): number {
  const scaleMax = LATENCY_SCALE_MAXES.find((step) => ms <= step);
  if (scaleMax === undefined) throw new Error(`latency ${ms}ms exceeds the largest scale step (${formatMs(DAY)})`);
  return scaleMax;
}
