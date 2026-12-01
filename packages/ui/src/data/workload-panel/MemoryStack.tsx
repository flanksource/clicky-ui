import { useLayoutEffect, useRef, useState } from "react";
import { ProgressBar } from "../ProgressBar";
import { formatBytes } from "../../lib/format";
import { cn } from "../../lib/utils";
import { memoryRegions, memorySegments, nativeMemoryRegion } from "./model";
import type {
  WorkloadJvmStatistics,
  WorkloadMemoryPart,
  WorkloadResourceStatistics,
} from "./types";

const LABEL_INSET_PX = 8;

/**
 * Whether the usage label fits inside the filled part of the bar. When it doesn't, the label is
 * pushed past the filled end so it stays readable on the track instead of spilling out in white.
 * Unmeasurable layouts (no layout engine) count as fitting.
 */
function useLabelFit(usedFraction: number) {
  const barRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const bar = barRef.current;
    const labelEl = labelRef.current;
    if (!bar || !labelEl) return;
    const measure = () => {
      const needed = labelEl.offsetWidth + LABEL_INSET_PX * 2;
      setFits(needed === LABEL_INSET_PX * 2 || needed <= bar.offsetWidth * usedFraction);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [usedFraction]);
  return { barRef, labelRef, fits };
}

export interface WorkloadMemoryStackProps {
  label: string;
  memory: WorkloadResourceStatistics;
  jvm: Pick<WorkloadJvmStatistics, "heap" | "regions">;
  part?: WorkloadMemoryPart;
  className?: string;
}

export function WorkloadMemoryStack({
  label,
  memory,
  jvm,
  part = "all",
  className,
}: WorkloadMemoryStackProps) {
  const { segments, usage, scale } = memorySegments({ memory, jvm, part });
  const usedFraction = scale > 0 ? Math.min(usage / scale, 1) : 0;
  const { barRef, labelRef, fits } = useLabelFit(usedFraction);
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-3 py-1 text-xs tabular-nums",
        className,
      )}
    >
      <div ref={barRef} className="relative min-w-0 flex-1">
        <ProgressBar
          label={label}
          segments={segments}
          total={scale}
          formatValue={formatBytes}
          height="h-6"
          className="rounded-md"
        />
        <span
          ref={labelRef}
          data-fits={fits}
          className={cn(
            "pointer-events-none absolute inset-y-0 flex items-center whitespace-nowrap font-medium",
            fits
              ? "left-2 text-white [text-shadow:0_0_2px_rgb(0_0_0/0.45)]"
              : "text-foreground",
          )}
          style={fits ? undefined : { left: `calc(${usedFraction * 100}% + ${LABEL_INSET_PX}px)` }}
        >
          {formatBytes(usage)}
        </span>
      </div>
      <span className="shrink-0 text-muted-foreground">
        {formatBytes(scale)}
      </span>
    </div>
  );
}

export function WorkloadMemoryLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
      {[...memoryRegions, nativeMemoryRegion].map(({ label, color }) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-sm"
            style={{ backgroundColor: color }}
          />
          {label}
        </span>
      ))}
    </div>
  );
}
