import { cn } from "../../lib/utils";
import { UiArrowDown, UiArrowUp, UiPulse, UiSkull, UiStack, UiTimer, UiWarningCircle } from "../../icons";
import { formatMs, latencyScaleMax, type Latency } from "./latency";

/** Rate, Errors and Duration for one role a workload plays in a flow. */
export interface RedMetrics {
  /** Requests per `per`. */
  requests: number;
  /** Rate unit after the request count; defaults to "/min". */
  per?: string;
  /** Error rate in percent; a zero rate is not drawn. */
  errorRate: number;
  /** Marks the error rate as breaching its budget: it turns red, icon included. */
  errorBreach?: boolean;
  /** Omitted when the role has no measured duration: the row then draws requests and errors only. */
  duration?: Latency;
  /** The flow direction this role handles: its arrow (↓ consume, ↑ produce) leads the rate instead of the pulse icon. */
  direction?: "consume" | "produce";
  /** Names the role. Shown above the values, or as the rate's tooltip when `direction` is set. */
  label?: string;
  /** The errors by status code (e.g. HTTP 401 ×2), drawn in the errors metric after the rate. */
  errorCodes?: ReadonlyArray<{ status: string; count: number }>;
  /** Names requests and errors in muted lowercase ("req", "errors") before their values. */
  labelled?: boolean;
}

/** Broker counters for one queue. Enqueued and dequeued are rates per `per`; size and dlq are message counts. */
export interface QueueCounts {
  size?: number;
  enqueued?: number;
  dequeued?: number;
  dlq?: number;
  /** Rate unit after enqueued and dequeued; defaults to "/min". */
  per?: string;
  /** Names enqueued and dequeued in muted lowercase before their values. */
  labelled?: boolean;
}

const ICON_CLASS = "h-2.5 w-2.5 shrink-0";

/** A metric's name in muted lowercase, before its value. */
function MetricLabel({ children }: { children: string }) {
  return <span className="text-muted-foreground" data-red-label>{children}</span>;
}
const DIRECTION_ICON = { consume: UiArrowDown, produce: UiArrowUp } as const;

const linearPct = (ms: number, scaleMax: number) => `${Math.min(ms / scaleMax, 1) * 100}%`;

/**
 * Duration: the average, then a bar from 0 to the smallest of 100ms, 1s, 10s, 1m, 10m, 1h, 8h, 1d that holds the
 * average, filled linearly to it, with ticks at p95 (foreground) and max (muted). A tick past the end pins to it and is
 * marked `data-latency-overflow`. Its min-width of 100% wraps it onto its own line in a wrapping row.
 */
export function LatencyBar({ latency }: { latency: Latency }) {
  const { avg, p95, max } = latency;
  if (!(avg <= p95 && p95 <= max)) throw new Error(`LatencyBar needs avg <= p95 <= max (got ${avg}, ${p95}, ${max})`);
  const scaleMax = latencyScaleMax(avg);
  const ticks = [{ key: "p95", ms: p95, className: "bg-foreground" }, { key: "max", ms: max, className: "bg-muted-foreground" }] as const;
  return (
    <span className="inline-flex items-center gap-1" style={{ minWidth: "100%" }} data-latency
      title={`avg ${formatMs(avg)} · p95 ${formatMs(p95)} · max ${formatMs(max)} (scale 0–${formatMs(scaleMax)})`}>
      <UiTimer className={cn(ICON_CLASS, "text-muted-foreground")} aria-label="duration" />
      <span>{formatMs(avg)}</span>
      <span className="relative h-1.5 min-w-12 flex-1 rounded-full bg-muted">
        <span className="absolute inset-y-0 left-0 rounded-full bg-muted-foreground/60" style={{ width: linearPct(avg, scaleMax) }} data-latency-fill />
        {ticks.map(({ key, ms, className }) => (
          <span key={key} className={cn("absolute -inset-y-0.5 w-px", className)} style={{ left: linearPct(ms, scaleMax) }}
            data-latency-tick={key} data-latency-overflow={ms > scaleMax || undefined} />
        ))}
      </span>
      <span className="font-mono text-[8px] text-muted-foreground" data-latency-scale-max>{formatMs(scaleMax)}</span>
    </span>
  );
}

/**
 * A RED row: requests, error rate and duration (when measured), each led by an icon. A `direction` arrow replaces the pulse icon and
 * the label; otherwise a `label` sits above the values. A breached error rate turns red; the errors metric is hidden
 * when both the rate and the error codes are empty.
 */
export function RedLine({ metrics }: { metrics: RedMetrics }) {
  const { requests, per = "/min", duration, direction, label, labelled = false } = metrics;
  const RequestsIcon = direction ? DIRECTION_ICON[direction] : UiPulse;
  const requestsLabel = direction ? `${label ?? direction} rate` : "requests";
  return (
    <div className="flex flex-col leading-tight" data-red-line>
      {!direction && label && <span className="truncate font-mono text-[8px] text-muted-foreground">{label}</span>}
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 whitespace-nowrap text-[9.5px] tabular-nums">
        <span className="inline-flex items-center gap-0.5" title={requestsLabel} data-red="requests">
          <RequestsIcon className={cn(ICON_CLASS, "text-muted-foreground")} aria-label={requestsLabel} />
          {labelled && <MetricLabel>req</MetricLabel>}
          {requests.toLocaleString("en-US")}{per}
        </span>
        <RedErrors metrics={metrics} />
        {duration && <LatencyBar latency={duration} />}
      </span>
    </div>
  );
}

function RedErrors({ metrics }: { metrics: RedMetrics }) {
  const { errorRate, errorBreach = false, errorCodes = [], labelled = false } = metrics;
  if (!Number.isFinite(errorRate) || errorRate < 0) throw new Error(`RedLine errorRate must be a percentage >= 0, got ${errorRate}`);
  if (errorRate === 0 && errorCodes.length === 0) return null;
  return (
    <span className={cn("inline-flex items-center gap-0.5", errorBreach && "text-destructive")} title="error rate" data-red="errors" data-breach={errorBreach || undefined}>
      <UiWarningCircle className={cn(ICON_CLASS, errorBreach ? "text-destructive" : "text-muted-foreground")} aria-label="error rate" />
      {labelled && <MetricLabel>errors</MetricLabel>}
      {errorRate !== 0 && `${errorRate.toFixed(1)}%`}
      {errorCodes.map(({ status, count }) => (
        <span key={status} className="font-mono" title={`${count} × ${status}`} data-red-error-code={status}>{status}<span className="text-muted-foreground">×{count}</span></span>
      ))}
    </span>
  );
}

const QUEUE_FIELDS = [
  { key: "size", title: "depth", Icon: UiStack, rate: false, labelled: false },
  { key: "enqueued", title: "enqueued", Icon: UiArrowUp, rate: true, labelled: true },
  { key: "dequeued", title: "dequeued", Icon: UiArrowDown, rate: true, labelled: true },
  { key: "dlq", title: "dead letter", Icon: UiSkull, rate: false, labelled: false },
] as const;

/**
 * A queue row: depth (a stack), enqueued (up), dequeued (down) and dead letters (a skull, red with its count: a dead
 * letter is always a breach). Missing or zero counters are not drawn; renders nothing when all are empty.
 */
export function QueueStats({ counts }: { counts: QueueCounts }) {
  const per = counts.per ?? "/min";
  const shown = QUEUE_FIELDS.map((field) => ({ ...field, value: counts[field.key] ?? 0 })).filter(({ value }) => value !== 0);
  if (shown.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-x-2 gap-y-0.5 whitespace-nowrap text-[9.5px] tabular-nums" data-queue-stats>
      {shown.map(({ key, title, Icon, rate, labelled, value }) => {
        const text = `${value.toLocaleString("en-US")}${rate ? per : ""}`;
        return (
          <span key={key} className={cn("inline-flex items-center gap-0.5", key === "dlq" && "text-destructive")} data-queue-stat={key} title={`${title} ${text}`}>
            <Icon className={cn(ICON_CLASS, key === "dlq" ? "text-destructive" : "text-muted-foreground")} aria-label={title} />
            {counts.labelled && labelled && <MetricLabel>{title}</MetricLabel>}
            {text}
          </span>
        );
      })}
    </span>
  );
}
