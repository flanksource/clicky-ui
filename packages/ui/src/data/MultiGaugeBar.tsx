import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../lib/utils";
import type { GaugeTone } from "./Gauge";

export interface GaugeMarker {
  label: string;
  value: number;
  id?: string;
  /** Keep the pointer and accessible value when the scale already labels it. */
  hideFromLegend?: boolean;
  /**
   * Ranges outline zero to value; pointers mark observations and ceilings; ticks are thin lines
   * across the track for thresholds (warn/breach) and need no band beside the track.
   */
  shape?: "pointer" | "range" | "tick";
  tone?: GaugeTone;
}
export interface MultiGaugeBarProps {
  label: string;
  icon?: ReactNode;
  average?: number;
  averageId?: string;
  /** Override Avg for point-in-time readings such as disk space used. */
  valueLabel?: string;
  /** Configured ceiling in the same units. Observations above it remain visible. */
  max?: number;
  markers?: readonly GaugeMarker[];
  formatValue?: (value: number) => string;
  /** Shared unit shown beside the scale, e.g. cores or GiB. */
  unit?: string;
  /** Compact inline presentation for table cells, with marker values in the tooltip. */
  variant?: "default" | "cell";
  /** `sm` draws a thin 8px track without the inline usage text; values stay in the summary. */
  size?: "md" | "sm";
  /** Side of the track the pointer markers sit on; `bottom` flips them to point up at the track. */
  /** Show the quarter-scale labels below the track. */
  showTicks?: boolean;
  markerSide?: "top" | "bottom";
  className?: string;
}

const pointerPath = { top: "M0 0H10L5 8Z", bottom: "M0 8H10L5 0Z" } as const;

/** How far a tick line extends past the track on each side. */
const TICK_OVERHANG_PX = 2;

const markerTone: Record<GaugeTone, string> = {
  neutral: "text-muted-foreground",
  success: "text-[var(--clicky-success)]",
  warning: "text-[var(--clicky-warning)]",
  danger: "text-[var(--clicky-error)]",
  info: "text-[var(--clicky-info)]",
};

export function MultiGaugeBar({
  label,
  icon,
  average,
  averageId,
  valueLabel,
  max,
  markers = [],
  formatValue = String,
  unit,
  variant = "default",
  size = "md",
  showTicks = true,
  markerSide = "top",
  className,
}: MultiGaugeBarProps) {
  const below = markerSide === "bottom";
  const trackHeight = size === "sm" ? 8 : 24;
  const values = [
    ...markers.map((marker) => marker.value),
    ...(average === undefined ? [] : [average]),
    ...(max === undefined ? [] : [max]),
  ];
  if (values.some((value) => !Number.isFinite(value) || value < 0))
    throw new Error("Gauge observations must be finite and non-negative");
  const ceiling = Math.max(0, ...values);
  const position = (value: number) =>
    ceiling === 0 ? 0 : (value / ceiling) * 100;
  const placed: { position: number; lane: number }[] = [];
  const laned = (marker: GaugeMarker) =>
    marker.shape !== "range" && marker.shape !== "tick";
  const layout = markers.map((marker) => {
    const x = position(marker.value);
    let lane = 0;
    while (
      laned(marker) &&
      placed.some(
        (item) => item.lane === lane && Math.abs(item.position - x) < 5,
      )
    )
      lane++;
    if (laned(marker)) placed.push({ position: x, lane });
    return { ...marker, position: x, lane };
  });
  const lanes = Math.max(0, ...placed.map((item) => item.lane));
  const onlyTicks =
    markers.length > 0 && markers.every((marker) => marker.shape === "tick");
  const markerBand = onlyTicks ? 0 : 8 + lanes * 8;
  const trackOffset = below ? 0 : markerBand;
  const usageLabel =
    average === undefined ? "Not collected" : formatValue(average);
  const usagePosition = average === undefined ? 0 : position(average);
  // The usage value sits inside the fill when its width allows, otherwise just
  // after the fill's end, re-measured whenever the fill or the value resizes.
  const fillRef = useRef<HTMLDivElement>(null);
  const usageRef = useRef<HTMLSpanElement>(null);
  // Static reports have no layout pass. Start on the wider side of the track.
  const [usageFits, setUsageFits] = useState(usagePosition >= 50);
  useLayoutEffect(() => {
    const fill = fillRef.current;
    const usage = usageRef.current;
    if (!fill || !usage) return;
    const measure = () => setUsageFits(usage.offsetWidth <= fill.offsetWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(fill);
    observer.observe(usage);
    return () => observer.disconnect();
  }, [usageLabel, usagePosition]);
  const reading = valueLabel ?? "Average";
  const summary = `${label}${unit ? ` (${unit})` : ""}. ${average === undefined ? `${reading} not collected` : `${reading} ${formatValue(average)}`}. ${markers.map((marker) => `${marker.label} ${formatValue(marker.value)}`).join(". ")}. Scale 0 to ${formatValue(ceiling)}`;
  return (
    <div
      className={cn(
        "min-w-0 w-full text-sm tabular-nums",
        variant === "default" && "rounded-xl border border-border bg-card p-4",
        className,
      )}
      role="img"
      aria-label={summary}
      title={variant === "cell" ? summary : undefined}
    >
      {variant === "default" && (
        <div className="flex items-center gap-1.5 font-medium text-foreground">
          {icon}
          {label}
        </div>
      )}
      <div
        className={cn(
          "flex items-start gap-3",
          variant === "default" ? "mt-3" : "py-1",
        )}
      >
        <div
          className="relative mx-1 min-w-0 flex-1"
          style={
            below
              ? { paddingBottom: `${markerBand}px` }
              : { paddingTop: `${markerBand}px` }
          }
        >
          <div
            data-gauge-track=""
            className={cn(
              "relative overflow-hidden bg-muted",
              size === "sm" ? "h-2 rounded-sm" : "h-6 rounded-md",
            )}
          >
            <div
              ref={fillRef}
              data-gauge-fill=""
              {...(size === "sm" && averageId ? { id: averageId } : {})}
              className={cn(
                "absolute inset-y-0 left-0 bg-[var(--clicky-success-500)]",
                size === "sm" ? "rounded-sm" : "rounded-md",
              )}
              style={{ width: `${usagePosition}%` }}
            />
            {size === "md" && (
              <span
                ref={usageRef}
                id={averageId}
                data-gauge-usage={usageFits ? "inside" : "outside"}
                className={cn(
                  "absolute inset-y-0 w-max whitespace-nowrap px-2 text-xs font-medium leading-6",
                  usageFits ? "text-white" : "text-foreground",
                )}
                style={{ left: usageFits ? "0%" : `${usagePosition}%` }}
              >
                {usageLabel}
              </span>
            )}
          </div>
          {[...layout]
            .sort((a, b) => b.lane - a.lane)
            .map((marker, index) => (
              <span
                key={index}
                data-gauge-marker={marker.label}
                data-gauge-shape={marker.shape ?? "pointer"}
                id={marker.id}
                title={`${marker.label}: ${formatValue(marker.value)}`}
                className={cn(
                  "absolute",
                  markerTone[marker.tone ?? "neutral"],
                  marker.shape === "range" &&
                    cn(
                      "border-dashed border-current",
                      size === "sm"
                        ? "h-2 rounded-sm border"
                        : "h-6 rounded-md border-2",
                    ),
                  marker.shape === "tick" &&
                    "flex w-2 -translate-x-1/2 justify-center",
                  laned(marker) && "w-2.5 -translate-x-1/2",
                )}
                style={
                  marker.shape === "range"
                    ? {
                        left: "0%",
                        width: `${marker.position}%`,
                        top: `${trackOffset}px`,
                      }
                    : marker.shape === "tick"
                      ? {
                          left: `${marker.position}%`,
                          top: `${trackOffset - TICK_OVERHANG_PX}px`,
                          height: `${trackHeight + TICK_OVERHANG_PX * 2}px`,
                        }
                      : {
                          left: `${marker.position}%`,
                          top: `${below ? trackHeight + marker.lane * 8 : (lanes - marker.lane) * 8}px`,
                          height: "8px",
                        }
                }
              >
                {marker.shape === "tick" && (
                  <span
                    className="h-full w-px bg-current"
                    aria-hidden="true"
                  />
                )}
                {laned(marker) && (
                  <svg
                    className="h-2 w-2.5 fill-current"
                    viewBox="0 0 10 8"
                    aria-hidden="true"
                  >
                    <path d={pointerPath[markerSide]} />
                  </svg>
                )}
              </span>
            ))}
          {variant === "default" && showTicks && (
            <div
              className={cn(
                "relative h-5 text-xs text-muted-foreground",
                below ? "mt-1" : "mt-3",
              )}
            >
              {(ceiling === 0 ? [0] : [0, 1, 2, 3]).map((tick) => (
                <span
                  key={tick}
                  data-gauge-tick=""
                  className="absolute -translate-x-1/2"
                  style={{ left: `${tick * 25}%` }}
                >
                  {formatValue((ceiling / 4) * tick)}
                </span>
              ))}
            </div>
          )}
        </div>
        <span
          data-gauge-max=""
          className={cn(
            "shrink-0 text-xs text-muted-foreground",
            size === "sm" ? "leading-[8px]" : "leading-6",
          )}
          style={{ paddingTop: `${trackOffset}px` }}
        >
          {formatValue(ceiling)}
          {unit ? ` ${unit}` : ""}
        </span>
      </div>
      {variant === "default" && (
        <div data-gauge-legend="" className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-muted-foreground">
          {average === undefined ? (
            <span>{valueLabel ?? "Avg"} not collected</span>
          ) : (
            <span
              title={`${valueLabel ?? "Avg"} ${formatValue(average)}`}
              className="inline-flex items-center gap-0.5 whitespace-nowrap"
            >
              <span
                className="h-3 w-1 rounded-full bg-[var(--clicky-success-500)]"
                aria-hidden="true"
              />
              <span>{valueLabel ?? "Avg"}</span>{" "}
              <span className="font-medium text-foreground">
                {formatValue(average)}
              </span>
            </span>
          )}
          {markers.filter((marker) => !marker.hideFromLegend).map((marker, index) => (
            <span
              key={index}
              title={`${marker.label} ${formatValue(marker.value)}`}
              className="inline-flex items-center gap-0.5 whitespace-nowrap"
            >
              {marker.shape === "tick" ? (
                <span
                  className={cn(
                    "h-3 w-px bg-current",
                    markerTone[marker.tone ?? "neutral"],
                  )}
                  aria-hidden="true"
                />
              ) : (
                <svg
                  className={cn(
                    "h-2 w-2.5 fill-current",
                    markerTone[marker.tone ?? "neutral"],
                  )}
                  viewBox="0 0 10 8"
                  aria-hidden="true"
                >
                  <path d={pointerPath[markerSide]} />
                </svg>
              )}
              <span>{marker.label}</span>{" "}
              <span className="font-medium text-foreground">
                {formatValue(marker.value)}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
