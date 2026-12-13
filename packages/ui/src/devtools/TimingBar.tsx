import { parseServerTiming, serverTimingCounterSummary, serverTimingMetricLabel } from "../data/server-timing";
import { formatLatency } from "./formatLatency";
import { HoverCard } from "../overlay/HoverCard";

const styles: Record<string, [string, string]> = {
  "cache.l0": ["L0", "bg-emerald-500"],
  "cache.l1": ["L1", "bg-sky-500"],
  "cache.l2": ["L2", "bg-indigo-500"],
  "cache.index": ["Index", "bg-teal-500"],
  "cache.source": ["Source", "bg-orange-500"],
  "collection.querysource": ["Query source", "bg-orange-500"],
  "changelog.read": ["Page read", "bg-cyan-500"],
  db: ["DB", "bg-amber-500"],
  sql: ["SQL", "bg-amber-500"],
  redis: ["Redis", "bg-rose-500"],
  other: ["Other", "bg-muted-foreground/50"],
};

export function TimingBar({ header, elapsed, feed = false }: { header: string | undefined; elapsed?: number; feed?: boolean }) {
  const metrics = parseServerTiming(header);
  const total = metrics.find((m) => m.name === "total")?.duration ?? elapsed;
  if (total === undefined) return <span className="text-muted-foreground">Unavailable</span>;
  const phases = metrics.filter((m) => m.name !== "total");
  const sum = phases.reduce((n, m) => n + m.duration, 0);
  if (sum < total) phases.push({ name: "other", duration: total - sum, counters: {} });
  const occurrences = new Map<string, number>();
  const parts = phases.map((metric) => {
    const phase = JSON.stringify([metric.name, metric.description]);
    const occurrence = (occurrences.get(phase) ?? 0) + 1;
    occurrences.set(phase, occurrence);
    const [name, color] = styles[metric.name] ?? [serverTimingMetricLabel(metric), "bg-violet-500"];
    return { key: `${phase}:${occurrence}`, name, color, ms: metric.duration, counters: serverTimingCounterSummary(metric) };
  });
  const scale = Math.max(total, sum);
  const label = [formatLatency(total), ...parts.map((p) => p.name + " " + formatLatency(p.ms))].join(" · ");
  return (
    <HoverCard
      placement="top"
      arrow={false}
      cardClassName="w-72 whitespace-normal p-3"
      trigger={
        <span role="img" aria-label={label} tabIndex={0} className="flex w-52 items-center gap-2 text-xs tabular-nums">
          <span className="flex h-2 flex-1 overflow-hidden rounded-full bg-muted">
            {parts.map((part) => (
              <span key={part.key} className={part.color} style={{ width: (scale ? (100 * part.ms) / scale : 0) + "%" }} />
            ))}
          </span>
          <span>{formatLatency(total)}</span>
        </span>
      }
    >
      <div className="space-y-1 text-xs tabular-nums">
        <div className="flex justify-between font-medium">
          <span>{feed ? "Feed delivery" : "Server timing"}</span>
          {formatLatency(total)}
        </div>
        {parts.map((part) => (
          <div key={part.key} className="flex items-center gap-2">
            <span className={"size-2 rounded-sm " + part.color} />
            <span className="flex-1">
              {part.name} {part.counters}
            </span>
            {formatLatency(part.ms)}
          </div>
        ))}
        {sum > total && <p>Phases overlap. Bar widths show their share of summed phase time.</p>}
        {feed && <p>Page read is shared by the batch. Filtering and expansion are measured per change.</p>}
      </div>
    </HoverCard>
  );
}
