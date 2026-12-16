import { markdownAttributes } from "../markdown";
import { cn } from "../lib/utils";
import { isTailwindColorClass } from "../lib/color";

export type ProgressSegment = {
  /** Numeric amount represented by this segment. */
  count: number;
  /** Segment fill: a Tailwind bg class (e.g. "bg-green-500") or a CSS color value. */
  color: string;
  /** Label used in the tooltip. */
  label: string;
};

export type ProgressBarProps = {
  /** Segments rendered in order from left to right. */
  segments: ProgressSegment[];
  /** Total value used to calculate segment percentages. */
  total: number;
  /** Accessible name for the measured resource. */
  label?: string;
  /** Formats amounts in tooltips and the accessible summary, e.g. bytes or durations. */
  formatValue?: (value: number) => string;
  /** Height utility class, e.g. `h-2`. */
  height?: string;
  /** Classes applied to the progressbar root. */
  className?: string;
};

export function ProgressBar({
  segments,
  total,
  label,
  formatValue = String,
  height = "h-2",
  className,
}: ProgressBarProps) {
  if (total === 0) return null;

  const tooltip = segments
    .filter((s) => s.count > 0)
    .map((s) => `${formatValue(s.count)} ${s.label}`)
    .join(", ");

  return (
    <div
      className={cn(
        "w-full bg-muted rounded-full flex overflow-hidden",
        height,
        className,
      )}
      title={tooltip}
      {...markdownAttributes({ kind: "progress" })}
      role="progressbar"
      aria-label={label}
      aria-valuetext={`${formatValue(segments.reduce((acc, s) => acc + s.count, 0))} of ${formatValue(total)}. ${tooltip}`}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={segments.reduce((acc, s) => acc + s.count, 0)}
    >
      {segments.map((seg, i) => {
        if (seg.count === 0) return null;
        const pct = (seg.count / total) * 100;
        const asClass = isTailwindColorClass(seg.color);
        return (
          <div
            key={i}
            className={cn(
              asClass ? seg.color : undefined,
              height,
              "transition-all duration-300",
            )}
            style={{
              width: `${pct}%`,
              ...(asClass ? {} : { backgroundColor: seg.color }),
            }}
            {...markdownAttributes({ kind: "segment", count: seg.count })}
            title={`${formatValue(seg.count)} ${seg.label}`}
          />
        );
      })}
    </div>
  );
}
