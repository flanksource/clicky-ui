import { useContext } from "react";
import { DurationRange } from "./DurationRange";
import { formatDurationExpr, parseDurationExpr, type DurationBounds, type DurationUnit } from "./duration-expr";
import type {
  FilterBarDurationFilter,
  FilterBarDurationValue,
  FilterBarFixedDurationFilter,
} from "./FilterBar";
import { FilterBarContext } from "./filter-bar-context";

type Placement = {
  /** Renders the panel itself, for a host that is already one. */
  inline?: boolean;
  /** Sits in a row that names the filter, so the trigger does not. */
  inRow?: boolean;
};

function usePlacementProps({ inline = false, inRow = false }: Placement) {
  const { compact } = useContext(FilterBarContext);
  return inRow ? { showLabel: false, emptyLabel: "Any" } : { inline, compact: compact && !inline };
}

export function DurationFilterField({ filter, ...placement }: { filter: FilterBarDurationFilter } & Placement) {
  const placed = usePlacementProps(placement);
  const unit = filter.unit ?? "ms";
  const { domainMin, domainMax, step } = filter;
  return (
    <span title={filter.description} className={placement.inline ? "block" : "inline-flex"}>
      <DurationRange
        mode="expr"
        label={filter.label}
        value={exprOf(filter.value, unit)}
        onApply={(next) => filter.onChange(boundsValue(next, unit))}
        unit={unit}
        {...placed}
        {...(domainMin !== undefined && domainMax !== undefined
          ? { domain: { min: domainMin, max: domainMax, ...(step !== undefined ? { step } : {}) } }
          : {})}
        {...(filter.minPlaceholder ? { placeholder: filter.minPlaceholder } : {})}
        {...(filter.maxPlaceholder ? { maxPlaceholder: filter.maxPlaceholder } : {})}
        {...(filter.disabled !== undefined ? { disabled: filter.disabled } : {})}
        {...(filter.className ? { className: filter.className } : {})}
      />
    </span>
  );
}

export function FixedDurationFilterField({ filter, ...placement }: { filter: FilterBarFixedDurationFilter } & Placement) {
  const placed = usePlacementProps(placement);
  return (
    <span title={filter.description} className={placement.inline ? "block" : "inline-flex"}>
      <DurationRange
        mode="fixed"
        label={filter.label}
        value={filter.value}
        onApply={filter.onChange}
        {...placed}
        {...(filter.presets ? { presets: filter.presets } : {})}
        {...(filter.placeholder ? { placeholder: filter.placeholder } : {})}
        {...(filter.disabled !== undefined ? { disabled: filter.disabled } : {})}
        {...(filter.className ? { className: filter.className } : {})}
      />
    </span>
  );
}

function exprOf(value: FilterBarDurationValue, unit: DurationUnit): string {
  const min = value.min?.trim();
  const max = value.max?.trim();
  const bounds: DurationBounds = {
    ...(min ? { min: { amount: min, unit: value.minUnit ?? unit, operator: value.minOperator ?? ">=" } } : {}),
    ...(max ? { max: { amount: max, unit: value.maxUnit ?? unit, operator: value.maxOperator ?? "<=" } } : {}),
  };
  return formatDurationExpr(bounds);
}

function boundsValue(expr: string, unit: DurationUnit): FilterBarDurationValue {
  const bounds = parseDurationExpr(expr, unit);
  if (!bounds) throw new Error(`DurationRange applied ${JSON.stringify(expr)}, which is not a duration expression`);
  const { min, max } = bounds;
  return {
    ...(min ? { min: min.amount, minUnit: min.unit, minOperator: min.operator } : {}),
    ...(max ? { max: max.amount, maxUnit: max.unit, maxOperator: max.operator } : {}),
  };
}
