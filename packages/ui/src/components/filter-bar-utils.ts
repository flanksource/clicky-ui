import type {
  FilterBarDateRangeFilter,
  FilterBarFilter,
  FilterBarRangeProps,
} from "./FilterBar";

// FilterExtension decorates a resolved filter before it renders — the FilterBar
// analogue of JsonSchemaForm's PreExtension. Consumers compose these in array
// order (each sees the prior's output) to stamp domain-specific touches such as
// an entity `icon` keyed on the filter's name, keeping FilterBar domain-agnostic.
export type FilterExtension = (filter: FilterBarFilter) => FilterBarFilter;

// applyFilterExtensions runs a filter through the composed extension stack.
export function applyFilterExtensions(
  filter: FilterBarFilter,
  extensions: FilterExtension[] | undefined,
): FilterBarFilter {
  if (!extensions || extensions.length === 0) return filter;
  return extensions.reduce((current, ext) => ext(current), filter);
}

// dateRangeFilterProps strips the filter's identity off, leaving the range the
// controls take. `key` in particular must not reach a component as a prop.
//
// It is also how a date-range filter is promoted out of the filter list into a
// bar's trailing range slot, which is why it lives here rather than beside the
// controls that spread it.
export function dateRangeFilterProps(
  filter: FilterBarDateRangeFilter,
): FilterBarRangeProps {
  const {
    key: _key,
    kind: _kind,
    label: _label,
    icon: _icon,
    description: _description,
    ...range
  } = filter;
  return range;
}

export function clearFilterBarFilter(filter: FilterBarFilter) {
  if (filter.kind === "enum" && filter.required) return;
  if (
    filter.kind === "text" ||
    filter.kind === "lookup" ||
    filter.kind === "workload" ||
    filter.kind === "fixed-duration" ||
    filter.kind === "enum"
  ) {
    filter.onChange("");
    return;
  }

  if (filter.kind === "lookup-multi" || filter.kind === "select-multi") {
    filter.onChange([]);
    return;
  }

  if (filter.kind === "number" || filter.kind === "duration") {
    filter.onChange({});
    return;
  }

  if (filter.kind === "boolean") {
    filter.onChange(false);
    return;
  }

  if (filter.kind === "tristate") {
    filter.onChange(undefined);
    return;
  }

  if (filter.kind === "date-range") {
    filter.onApply("", "");
    return;
  }

  filter.onChange({});
}

export function isFilterBarFilterActive(filter: FilterBarFilter) {
  if (filter.kind === "date-range") {
    return (
      String(filter.from ?? "").trim() !== "" ||
      String(filter.to ?? "").trim() !== ""
    );
  }
  if (filter.kind === "enum" && filter.required) return false;
  if (
    filter.kind === "text" ||
    filter.kind === "lookup" ||
    filter.kind === "workload" ||
    filter.kind === "fixed-duration" ||
    filter.kind === "enum"
  ) {
    return String(filter.value ?? "").trim() !== "";
  }
  if (filter.kind === "lookup-multi" || filter.kind === "select-multi") {
    return filter.value.length > 0;
  }
  if (filter.kind === "number" || filter.kind === "duration") {
    return (
      String(filter.value.min ?? "").trim() !== "" ||
      String(filter.value.max ?? "").trim() !== ""
    );
  }
  if (filter.kind === "boolean") return filter.value;
  // Unset is "no filter"; both true and false narrow the result set.
  if (filter.kind === "tristate") return filter.value !== undefined;
  return Object.keys(filter.value).length > 0;
}
