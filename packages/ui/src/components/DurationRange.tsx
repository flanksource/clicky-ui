import { useEffect, useState, type KeyboardEvent } from "react";
import { Icon } from "../data/Icon";
import { UiArrowRight, UiWatch } from "../icons";
import { cn } from "../lib/utils";
import { ChipRows, type ChipRow } from "./chip-rows";
import {
  durationMs,
  formatDurationAmount,
  formatDurationExpr,
  parseDuration,
  parseDurationExpr,
  type DurationBounds,
  type DurationUnit,
} from "./duration-expr";
import { RangePanelFooter, RangePanelHeader, RangePopover } from "./range-popover";
import { RangeSlider } from "./RangeSlider";

export type DurationRangeMode = "fixed" | "expr";

export type DurationRangeProps = {
  /** `fixed` picks one duration (`5m`); `expr` bounds one from either side (`>=100ms,<5s`). */
  mode?: DurationRangeMode;
  label?: string;
  /** Current value in the mode's form; empty when unset. */
  value?: string;
  /** Called with the new value, or an empty string once cleared. */
  onApply: (value: string) => void;
  /** Quick picks, shown as one row per unit. In `expr` they are lower bounds. */
  presets?: string[];
  /** Quick picks for the upper bound in `expr`. */
  maxPresets?: string[];
  /** Unit of a number typed without one. Defaults to `ms`. */
  unit?: DurationUnit;
  /** Limits of an optional slider in `expr`, in `unit`. */
  domain?: { min: number; max: number; step?: number };
  /** Shows the label before the value in the trigger. Defaults to true. */
  showLabel?: boolean;
  /** Trigger text when nothing is set; defaults to the label alone. */
  emptyLabel?: string;
  placeholder?: string;
  maxPlaceholder?: string;
  align?: "left" | "right";
  disabled?: boolean;
  /** Icon-only trigger: the value moves into its accessible name and tooltip. */
  compact?: boolean;
  /** Renders the panel in place of the trigger. A typed value applies on Enter or when its input loses focus. */
  inline?: boolean;
  className?: string;
  triggerClassName?: string;
  panelClassName?: string;
};

const PRESETS: Record<DurationRangeMode, string[]> = {
  fixed: ["100ms", "250ms", "500ms", "1s", "5s", "10s", "30s", "1m", "5m", "15m", "30m", "1h", "2h", "4h", "8h"],
  expr: ["10ms", "50ms", "100ms", "250ms", "500ms", "1s", "2s", "5s", "10s", "30s", "1m", "5m", "10m", "30m"],
};
const MAX_PRESETS = ["10ms", "100ms", "1s", "10s", "1m"];

type Draft = { low: string; high: string };

export function DurationRange({
  mode = "expr",
  label = "Duration",
  value = "",
  onApply,
  presets = PRESETS[mode],
  maxPresets = MAX_PRESETS,
  unit = "ms",
  domain,
  showLabel = true,
  emptyLabel,
  placeholder = mode === "fixed" ? "5m" : ">= 100ms",
  maxPlaceholder = "<= 5s",
  align = "left",
  disabled = false,
  compact = false,
  inline = false,
  className,
  triggerClassName,
  panelClassName,
}: DurationRangeProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => draftOf(mode, value, unit));
  const [invalid, setInvalid] = useState(false);
  const shown = inline || open;
  useEffect(() => {
    if (!shown) return;
    setDraft(draftOf(mode, value, unit));
    setInvalid(false);
  }, [mode, shown, unit, value]);

  const commit = (next: string) => {
    setInvalid(false);
    if (next !== value) onApply(next);
    setOpen(false);
  };
  const applyDraft = () => {
    const next = valueOf(mode, draft, unit);
    if (next === undefined) setInvalid(true);
    else commit(next);
  };
  const bounds = mode === "expr" ? (parseDurationExpr(value, unit) ?? {}) : {};
  const rows =
    mode === "fixed"
      ? fixedRows({ label, presets, value, unit, onPick: commit })
      : boundRows({ label, presets, maxPresets, bounds, onPick: (next) => commit(formatDurationExpr(next)) });

  const input = (edge: keyof Draft, name: string, hint: string) => (
    <input
      type="text"
      aria-label={name}
      aria-invalid={invalid || undefined}
      placeholder={hint}
      value={draft[edge]}
      disabled={disabled}
      onChange={(event) => {
        setInvalid(false);
        setDraft({ ...draft, [edge]: event.target.value });
      }}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        applyDraft();
      }}
      {...(inline ? { onBlur: applyDraft } : {})}
      className="h-8 w-full min-w-0 rounded-md border border-input bg-background px-2 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
    />
  );

  const panel = (
    <>
      {!inline && <RangePanelHeader label={label} hint={mode === "fixed" ? "Fixed" : "Expression"} />}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <fieldset disabled={disabled} className="min-w-0">
          <ChipRows label={`${label} quick picks`} rows={rows} />
        </fieldset>
        <div className={cn("space-y-1.5 border-t border-border/60 bg-muted/30 px-3.5 py-2.5", inline && "rounded-b-md")}>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Custom</div>
          {mode === "expr" && domain && (
            <DomainSlider label={label} domain={domain} unit={unit} bounds={bounds} onChange={(next) => onApply(formatDurationExpr(next))} />
          )}
          {mode === "fixed" ? (
            input("low", label, placeholder)
          ) : (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
              {input("low", `${label} minimum`, placeholder)}
              <Icon icon={UiArrowRight} className="text-[12px] text-muted-foreground" />
              {input("high", `${label} maximum`, maxPlaceholder)}
            </div>
          )}
          {invalid && (
            <p role="alert" className="text-xs text-destructive">
              {mode === "fixed"
                ? "Enter a duration such as 500ms or 1m30s."
                : "Enter durations such as 500ms or <5s, the minimum no longer than the maximum."}
            </p>
          )}
        </div>
      </div>
      {!inline && (
        <RangePanelFooter clearDisabled={!value} onClear={() => commit("")} onCancel={() => setOpen(false)} onApply={applyDraft} />
      )}
    </>
  );

  if (inline) {
    return (
      <div role="group" aria-label={label} className={cn("flex min-w-0 flex-col", className)}>
        {panel}
      </div>
    );
  }
  const text = summaryOf(mode, value, unit);
  return (
    <RangePopover
      label={label}
      icon={UiWatch}
      summary={text || emptyLabel || label}
      trigger={
        text ? (
          <>
            {showLabel && <span className="mr-1.5 text-muted-foreground">{label}</span>}
            {text}
          </>
        ) : (
          <span className="text-muted-foreground">{emptyLabel ?? label}</span>
        )
      }
      open={open}
      onOpenChange={setOpen}
      align={align}
      disabled={disabled}
      compact={compact}
      className={className}
      triggerClassName={cn("max-w-[16rem]", triggerClassName)}
      panelClassName={panelClassName}
    >
      {panel}
    </RangePopover>
  );
}

function draftOf(mode: DurationRangeMode, value: string, unit: DurationUnit): Draft {
  if (mode === "fixed") return { low: value, high: "" };
  // An expression that cannot be read stays in view to be corrected.
  const { min, max } = parseDurationExpr(value, unit) ?? { min: undefined, max: undefined };
  if (!min && !max) return { low: value, high: "" };
  return {
    low: min ? `${min.operator === ">" ? ">" : ""}${formatDurationAmount(min)}` : "",
    high: max ? `${max.operator === "<" ? "<" : ""}${formatDurationAmount(max)}` : "",
  };
}

/** The value a draft stands for, or undefined when it cannot be read. */
function valueOf(mode: DurationRangeMode, draft: Draft, unit: DurationUnit): string | undefined {
  const low = draft.low.trim();
  if (mode === "fixed") {
    if (!low) return "";
    const amount = parseDuration(low, unit);
    return amount && formatDurationAmount(amount);
  }
  const high = draft.high.trim();
  const min = parseDurationExpr(low && !/^[<>]/.test(low) ? `>=${low}` : low, unit);
  const max = parseDurationExpr(high && !/^[<>]/.test(high) ? `<=${high}` : high, unit);
  if (!min || !max || min.max || max.min) return undefined;
  const joined = parseDurationExpr(formatDurationExpr({ ...min, ...max }), unit);
  return joined && formatDurationExpr(joined);
}

function summaryOf(mode: DurationRangeMode, value: string, unit: DurationUnit): string {
  if (mode === "fixed") return value;
  const bounds = parseDurationExpr(value, unit);
  if (!bounds) return value;
  const symbol = { ">=": "≥", "<=": "≤", ">": ">", "<": "<" };
  return [bounds.min, bounds.max]
    .flatMap((edge) => (edge ? [`${symbol[edge.operator]} ${formatDurationAmount(edge)}`] : []))
    .join(", ");
}

/** The presets as amounts, one group per unit in the order they were given. */
function byUnit(presets: string[]) {
  const amounts = presets.map((preset) => {
    const amount = parseDuration(preset);
    if (!amount) throw new Error(`DurationRange: preset ${JSON.stringify(preset)} is not a duration`);
    return amount;
  });
  return [...new Set(amounts.map((amount) => amount.unit))].map((unit) => ({
    unit,
    amounts: amounts.filter((amount) => amount.unit === unit),
  }));
}

function fixedRows({ label, presets, value, unit, onPick }: {
  label: string;
  presets: string[];
  value: string;
  unit: DurationUnit;
  onPick: (value: string) => void;
}): ChipRow[] {
  const current = parseDuration(value, unit);
  return byUnit(presets).map((group) => ({
    id: group.unit,
    label: group.unit,
    chips: group.amounts.map((amount) => {
      const text = formatDurationAmount(amount);
      return {
        key: text,
        label: text,
        title: text,
        ariaLabel: `${label} ${text}`,
        active: current !== undefined && durationMs(current) === durationMs(amount),
        onSelect: () => onPick(text),
      };
    }),
  }));
}

/** Picking a bound keeps the other where both can hold; picking the current bound removes it. */
function boundRows({ label, presets, maxPresets, bounds, onPick }: {
  label: string;
  presets: string[];
  maxPresets: string[];
  bounds: DurationBounds;
  onPick: (bounds: DurationBounds) => void;
}): ChipRow[] {
  const { min, max } = bounds;
  const row = (edge: "min" | "max", id: string, rowLabel: string, amounts: ReturnType<typeof byUnit>[number]["amounts"]): ChipRow => ({
    id,
    label: rowLabel,
    chips: amounts.map((amount) => {
      const ms = durationMs(amount);
      const current = edge === "min" ? min : max;
      const active = current !== undefined && durationMs(current) === ms;
      const text = formatDurationAmount(amount);
      const phrase = `${edge === "min" ? "at least" : "at most"} ${text}`;
      return {
        key: text,
        label: text,
        title: phrase,
        ariaLabel: `${label} ${phrase}`,
        active,
        onSelect: () =>
          onPick(
            edge === "min"
              ? { ...(active ? {} : { min: { ...amount, operator: ">=" as const } }), ...(max && durationMs(max) >= ms ? { max } : {}) }
              : { ...(min && durationMs(min) <= ms ? { min } : {}), ...(active ? {} : { max: { ...amount, operator: "<=" as const } }) },
          ),
      };
    }),
  });
  return [
    ...byUnit(presets).map((group) => row("min", `min-${group.unit}`, `≥ ${group.unit}`, group.amounts)),
    ...(maxPresets.length ? [row("max", "max", "≤", byUnit(maxPresets).flatMap((group) => group.amounts))] : []),
  ];
}

function DomainSlider({ label, domain, unit, bounds, onChange }: {
  label: string;
  domain: NonNullable<DurationRangeProps["domain"]>;
  unit: DurationUnit;
  bounds: DurationBounds;
  onChange: (bounds: DurationBounds) => void;
}) {
  const inUnit = (edge: DurationBounds["min"] | DurationBounds["max"], fallback: number) =>
    edge ? Math.min(domain.max, Math.max(domain.min, durationMs(edge) / durationMs({ amount: "1", unit }))) : fallback;
  return (
    <div className="relative h-6">
      <RangeSlider
        min={domain.min}
        max={domain.max}
        step={domain.step ?? 1}
        value={[inUnit(bounds.min, domain.min), inUnit(bounds.max, domain.max)]}
        ariaLabelMin={`${label} minimum slider`}
        ariaLabelMax={`${label} maximum slider`}
        onChange={([low, high]) =>
          onChange({
            ...(low > domain.min ? { min: { amount: String(low), unit, operator: ">=" as const } } : {}),
            ...(high < domain.max ? { max: { amount: String(high), unit, operator: "<=" as const } } : {}),
          })
        }
      />
    </div>
  );
}
