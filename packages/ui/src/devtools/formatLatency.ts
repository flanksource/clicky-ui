import { formatServerTimingDuration } from "../data/server-timing";

export function formatLatency(ms: number) {
  if (ms > 0 && ms < 0.001) return Math.round(ms * 1e6) + " ns";
  if (ms > 0 && ms < 1) return Number((ms * 1000).toFixed(1)) + " µs";
  return formatServerTimingDuration(ms);
}
