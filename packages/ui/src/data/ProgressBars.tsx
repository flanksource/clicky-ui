import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { Icon, type StaticIconComponent } from "./Icon";
import { deriveProgressBars, type ProgressBarsModel } from "./ProgressBars.model";
import { GaugeHoverCard, type GaugeHoverRow } from "./GaugeHoverCard";

export type ProgressBarsVariant = "default" | "cell";
export type ProgressBarsOrientation = "horizontal" | "vertical";

/**
 * Describes what one bar represents, letting the same component render CPU cores,
 * memory gigabytes, or any other quantised capacity. Defaults model CPU cores.
 */
export interface ProgressBarsUnit {
  /** Raw value that fills one bar, in the domain of `usage`/`max`. Default 1000 (millicores → 1 core). */
  perBar?: number;
  /** Caption/tooltip suffix naming the unit, plural. Default "cores". Empty when `format` already carries the unit (e.g. "125%"). */
  label?: string;
  /** Per-bar hover tooltip noun, singular. Default "core". */
  barLabel?: string;
  /** Format a bar-unit count for the caption. Default: integers as-is, else 1 decimal. */
  format?: (units: number) => string;
}

/** Summary statistics for the hover card, in the same domain as `usage`/`max`. */
export interface ProgressBarsStats {
  /** Smallest value over the window. */
  min: number;
  /** Largest value over the window. */
  max: number;
  /** Mean value over the window. */
  avg: number;
}

export interface ProgressBarsProps {
  /** Usage that fills the bars, in the raw domain (e.g. CPU millicores). */
  usage: number | undefined;
  /**
   * The capacity, in the same raw domain as `usage`. Determines the number of
   * bars (one per `unit.perBar`). When omitted or 0, the bar count falls back to
   * the ceiling of the usage so an unbounded reading still renders.
   */
  max?: number;
  /** What one bar represents. Defaults to CPU cores (perBar 1000, label "cores"). */
  unit?: ProgressBarsUnit;
  title: string;
  /** Iconify name or static icon component shown beside the label. */
  icon?: string | StaticIconComponent;
  /**
   * Utilisation thresholds (percent of capacity) at which the fill turns amber
   * then red. Defaults to [75, 90].
   */
  thresholds?: [warning: number, danger: number];
  /** Visual density/layout. `cell` is a compact inline form for table/grid cells. */
  variant?: ProgressBarsVariant;
  /** Show the title text. Icons and values remain visible unless separately hidden. */
  showLabel?: boolean;
  /** Show the value/capacity caption. Icons and bars remain visible when false. */
  showValue?: boolean;
  /**
   * Include the capacity in the caption ("2.3 / 4 cores"). Defaults to false — the
   * caption shows only the current value ("2.3 cores") since the bars already
   * convey capacity. Set true to append the "/ <capacity>".
   */
  showCapacity?: boolean;
  /** Bar direction. Vertical bars fill bottom-up; horizontal bars fill left-to-right. */
  orientation?: ProgressBarsOrientation;
  /**
   * Summary stats for the hover card's Min/Max/Avg rows, in the SAME raw domain as
   * `usage`/`max` (NOT divided by perBar). Pass null to omit those rows.
   */
  stats?: ProgressBarsStats | null;
  /**
   * Wrap the bars in a hover card summarising the metric (label + current / min /
   * max / avg / capacity). Defaults to true.
   */
  hoverCard?: boolean;
  /** Footer note in the hover card, e.g. the look-back window ("over last 1h"). */
  hoverFooter?: ReactNode;
  /**
   * A failed read. Its message replaces the caption (in red) and the accessible
   * label's reading, and is the hover card's only row, as TimeseriesGauge shows one.
   */
  error?: Error | null;
  className?: string;
}

function toneClass(pct: number, [warn, danger]: [number, number]): string {
  if (pct >= danger) return "bg-red-500";
  if (pct >= warn) return "bg-amber-500";
  return "bg-emerald-500";
}

function ProgressBarsIcon({ icon }: { icon: string | StaticIconComponent }) {
  if (typeof icon === "string") {
    return (
      <Icon
        name={icon}
        width={14}
        height={14}
        className="text-muted-foreground"
      />
    );
  }
  return (
    <Icon
      icon={icon}
      width={14}
      height={14}
      className="text-muted-foreground"
    />
  );
}

function defaultFormatUnits(units: number): string {
  return Number.isInteger(units) ? String(units) : units.toFixed(1);
}

function progressBarsHoverRows({
  model,
  thresholds,
  stats,
  perBar,
  format,
  error,
}: {
  model: ProgressBarsModel;
  thresholds: NonNullable<ProgressBarsProps["thresholds"]>;
  stats: ProgressBarsStats | null | undefined;
  perBar: number;
  format: (units: number) => string;
  error: Error | null;
}): GaugeHoverRow[] {
  if (error) return [{ label: "Error", value: error.message, tone: "text-red-500" }];
  if (!model.hasUsage) return [];

  const current: GaugeHoverRow = { label: "Current", value: format(model.usageUnits) };
  if (model.limitUnits !== undefined) {
    const [warning, danger] = thresholds;
    current.tone = model.pct >= danger
      ? "text-red-500"
      : model.pct >= warning ? "text-amber-500" : "text-emerald-500";
  }
  const rows = [current];
  if (stats) {
    rows.push(
      { label: "Min", value: format(stats.min / perBar) },
      { label: "Max", value: format(stats.max / perBar) },
      { label: "Avg", value: format(stats.avg / perBar) },
    );
  }
  if (model.limitUnits !== undefined) {
    rows.push({ label: "Capacity", value: format(model.limitUnits) });
  }
  return rows;
}

function ProgressBarsTrack({
  model,
  orientation,
  variant,
  barLabel,
  tone,
}: {
  model: ProgressBarsModel;
  orientation: ProgressBarsOrientation;
  variant: ProgressBarsVariant;
  barLabel: string;
  tone: string;
}) {
  const isCell = variant === "cell";
  const vertical = orientation === "vertical";
  const capacity = model.hasUsage && model.limitUnits;
  const withinLimit = capacity && model.usageUnits <= capacity;
  const isDense = model.barCount > 4;
  const trackLayout = vertical ? "items-end" : "flex-col justify-center";
  const trackWidth = vertical ? undefined : isCell ? "w-10" : "w-16";
  const trackHeight = isCell ? "h-4 gap-px" : "h-10 gap-0.5";
  const verticalBarWidth = isCell
    ? (isDense ? "w-[3px]" : "w-1.5")
    : (isDense ? "w-1" : "w-2");
  const barClass = vertical
    ? cn("h-full", verticalBarWidth, isCell ? "rounded-[2px]" : "rounded-sm")
    : "min-h-px w-full flex-1 rounded-[2px]";

  return (
    <span
      className={cn("flex shrink-0", trackLayout, trackWidth, trackHeight)}
      aria-hidden={isCell ? "true" : undefined}
      data-orientation={orientation}
      data-markdown-kind={withinLimit ? "progress" : undefined}
      data-markdown-text={capacity && !withinLimit ? `${Math.round(100 * model.usageUnits / capacity)}%` : undefined}
      role={withinLimit ? "meter" : undefined}
      aria-label={withinLimit ? barLabel : undefined}
      aria-valuenow={withinLimit ? model.usageUnits : undefined}
      aria-valuemax={withinLimit ? capacity : undefined}
      data-bar-count={model.barCount}
      data-bar-density={isDense ? "compact" : "default"}
    >
      {model.bars.map((bar, i) => {
        const barPct = `${Math.round(bar.fill * 100)}%`;
        const title = `${barLabel} ${i + 1}: ${barPct}`;
        return (
          <span
            key={i}
            className={cn("relative overflow-hidden bg-muted", barClass)}
            title={title}
            aria-label={isCell ? undefined : title}
            data-fill={bar.fill}
          >
            <span
              className={cn("absolute bottom-0 left-0 transition-all duration-300", tone)}
              style={vertical ? { height: barPct, right: 0 } : { width: barPct, top: 0 }}
            />
          </span>
        );
      })}
    </span>
  );
}

function ProgressBarsLabel({ title, icon, showLabel }: {
  title: string;
  icon: ProgressBarsProps["icon"];
  showLabel: boolean;
}) {
  if (!icon && !showLabel) return null;
  return (
    <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
      {icon ? <ProgressBarsIcon icon={icon} /> : null}
      {showLabel && <span className="min-w-0 truncate">{title}</span>}
    </span>
  );
}

function ProgressBarsValue({ text, error, isCell }: { text: string; error: Error | null; isCell: boolean }) {
  return error ? (
    <span className={cn("min-w-0 max-w-full truncate text-red-500", !isCell && "text-xs")} title={error.message}>
      {error.message}
    </span>
  ) : (
    <span className={cn("shrink-0 font-semibold tabular-nums text-foreground", !isCell && "text-xs")}>
      {text}
    </span>
  );
}

function progressBarsCaptions({
  model,
  showCapacity,
  formatUnits,
  withUnit,
}: {
  model: ProgressBarsModel;
  showCapacity: boolean;
  formatUnits: (units: number) => string;
  withUnit: (text: string) => string;
}) {
  if (!model.hasUsage) return { caption: "—", compact: "—" };
  const usage = formatUnits(model.usageUnits);
  if (!showCapacity) return { caption: withUnit(usage), compact: withUnit(usage) };
  const capacity = model.limitUnits === undefined ? "?" : formatUnits(model.limitUnits);
  return { caption: withUnit(`${usage} / ${capacity}`), compact: withUnit(`${usage}/${capacity}`) };
}

function ProgressBarsLayout({
  title,
  titleText,
  isCell,
  showAccessibleLabel,
  bars,
  value,
  label,
  hoverRows,
  hoverFooter,
  className,
}: {
  title: string;
  titleText: string;
  isCell: boolean;
  showAccessibleLabel: boolean;
  bars: ReactNode;
  value: ReactNode;
  label: ReactNode;
  hoverRows: GaugeHoverRow[];
  hoverFooter: ReactNode;
  className: string | undefined;
}) {
  const useHover = hoverRows.length > 0;
  const accessibleLabel = useHover || showAccessibleLabel ? titleText : undefined;
  const trigger = isCell ? (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap align-middle text-xs",
        className,
      )}
      title={useHover ? undefined : titleText}
      aria-label={accessibleLabel}
    >
      {label}
      {bars}
      {value}
    </span>
  ) : (
    <div
      className={cn("flex flex-col items-center gap-1", className)}
      title={useHover ? undefined : accessibleLabel}
      aria-label={accessibleLabel}
    >
      {bars}
      {value}
      {label}
    </div>
  );
  if (!useHover) return trigger;
  return (
    <GaugeHoverCard
      title={title}
      rows={hoverRows}
      footer={hoverFooter}
      trigger={trigger}
      {...(!isCell && { className: "w-full justify-center" })}
    />
  );
}

/**
 * ProgressBars renders quantised utilisation as a row of bars — one bar per unit
 * of capacity (the ceiling of the limit) — filled left to right by the usage. The
 * bar that straddles the usage boundary is partially filled ("blocked out") to
 * show the fractional unit in use, and the trailing bars stay empty to show
 * headroom; the bar colour crosses warning and danger thresholds. A "<used> /
 * <capacity>" caption sits below with the icon+title. It is purely presentational
 * — pass plain `usage`/`max` numbers (TimeseriesCoreBars wraps it with live data).
 */
export function ProgressBars({
  usage,
  max,
  unit,
  title,
  icon,
  thresholds = [75, 90],
  variant = "default",
  showLabel = true,
  showValue = true,
  showCapacity = false,
  orientation = "vertical",
  stats,
  hoverCard = true,
  hoverFooter,
  error = null,
  className,
}: ProgressBarsProps) {
  const {
    perBar = 1000,
    label: unitLabel = "cores",
    barLabel = "core",
    format: formatUnits = defaultFormatUnits,
  } = unit ?? {};

  const model = deriveProgressBars(usage, max, perBar);
  const withUnit = (text: string) => (unitLabel ? `${text} ${unitLabel}` : text);
  const { caption, compact } = progressBarsCaptions({ model, showCapacity, formatUnits, withUnit });
  const titleText = `${title}: ${error ? error.message : compact}`;
  const isCell = variant === "cell";

  const hoverRows = hoverCard
    ? progressBarsHoverRows({
        model, thresholds, error, stats, perBar,
        format: (units) => withUnit(formatUnits(units)),
      })
    : [];
  return (
    <ProgressBarsLayout
      title={title}
      titleText={titleText}
      isCell={isCell}
      showAccessibleLabel={!showLabel || !showValue}
      bars={
        <ProgressBarsTrack
          model={model}
          orientation={orientation}
          variant={variant}
          barLabel={barLabel}
          tone={toneClass(model.pct, thresholds)}
        />
      }
      value={showValue && (
        <ProgressBarsValue text={isCell ? compact : caption} error={error} isCell={isCell} />
      )}
      label={<ProgressBarsLabel title={title} icon={icon} showLabel={showLabel} />}
      hoverRows={hoverRows}
      hoverFooter={hoverFooter}
      className={className}
    />
  );
}
