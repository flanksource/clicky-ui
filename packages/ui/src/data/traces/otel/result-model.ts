import type { Summary } from "./api";

export const startMs = (trace: Summary) => Date.parse(trace.startedAt);
export const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** How long ago, in the largest whole unit up to days. */
export function ago(ms: number): string {
  const units: [number, string][] = [[86_400_000, "d"], [3_600_000, "h"], [60_000, "m"]];
  const [size, unit] = units.find(([size]) => ms >= size) ?? [1000, "s"];
  return `${Math.max(0, Math.round(ms / size))}${unit} ago`;
}

/** A time on an axis over span: no more of it than the axis needs to tell its ticks apart. */
export function timeLabel(ms: number, span: number): string {
  const time = { hour: "2-digit", minute: "2-digit" } as const;
  if (span >= 86_400_000) return new Date(ms).toLocaleString([], { day: "numeric", month: "short", ...time });
  return span >= 600_000 ? new Date(ms).toLocaleTimeString([], time) : clock(ms);
}

const MAX_TICKS = 4;

/**
 * A logarithmic axis over the durations, so one slow trace does not flatten the rest: at is a duration's place from 0
 * to 1, and ticks are up to four round durations.
 */
export function durationAxis(durations: number[]): { ticks: number[]; at: (ms: number) => number } {
  const timed = durations.filter(ms => ms > 0);
  const fastest = timed.length ? timed.reduce((a, b) => Math.min(a, b), Infinity) : 1;
  const slowest = timed.length ? timed.reduce((a, b) => Math.max(a, b), -Infinity) : 1;
  const low = Math.log10(fastest / 1.4);
  const high = Math.log10(slowest * 1.4);
  const decades = Array.from({ length: Math.ceil(high) - Math.floor(low) + 1 }, (_, index) => 10 ** (Math.floor(low) + index));
  const inside = (ms: number) => Math.log10(ms) >= low && Math.log10(ms) <= high;
  const fine = decades.flatMap(decade => [decade, 2 * decade, 5 * decade]).filter(inside);
  const coarse = decades.filter(inside);
  const round = fine.length <= MAX_TICKS ? fine : coarse.length > 1 ? coarse : fine;
  const every = Math.ceil(round.length / MAX_TICKS);
  return {
    ticks: round.length ? round.filter((_, index) => index % every === 0) : [slowest],
    at: ms => ms <= 0 ? 0 : (Math.log10(ms) - low) / (high - low),
  };
}

/** Traces drawn at one place, in pixels from the bottom left. */
export type Mark = { x: number; y: number; traces: Summary[] };

/** The marks of traces, by start time: a trace within reach of an earlier one's mark joins it. */
export function marksOf(traces: Summary[], place: (trace: Summary) => { x: number; y: number }, reach: number): Mark[] {
  const marks: Mark[] = [];
  for (const trace of traces.toSorted((a, b) => startMs(a) - startMs(b))) {
    const { x, y } = place(trace);
    const near = marks.find(mark => Math.hypot(mark.x - x, mark.y - y) <= reach);
    if (near) near.traces.push(trace);
    else marks.push({ x, y, traces: [trace] });
  }
  return marks;
}
