import {
  cloneElement,
  isValidElement,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react";
import type { FilterMode } from "../data/FilterPill";
import { Icon, LabelIcon, type IconProps, type LabelIconSpec } from "../data/Icon";
import { FILTER_INPUT_DEBOUNCE_MS, FilterBarContext } from "./filter-bar-context";
import type { MultiSelectOption } from "./MultiSelect";

export type FilterBarMultiFilterMode = Extract<FilterMode, "include" | "exclude">;

// mergeMultiSelectOptions concatenates two option lists, deduping by value with
// the first list (the head) taking precedence on ordering and label.
export function mergeMultiSelectOptions(
  head: MultiSelectOption[],
  extra: MultiSelectOption[],
): MultiSelectOption[] {
  if (extra.length === 0) return head;
  const seen = new Set(head.map((o) => o.value));
  const merged = [...head];
  for (const option of extra) {
    if (!seen.has(option.value)) {
      seen.add(option.value);
      merged.push(option);
    }
  }
  return merged;
}

/** The footer under a list that holds only `listed` of `total` options. */
export function moreOptionsHint({
  listed,
  total,
  searchable,
}: {
  listed: number;
  total: number | undefined;
  searchable: boolean;
}) {
  const more = total ? total - listed : 0;
  return more > 0
    ? `… and ${more.toLocaleString()} more${searchable ? " — type to search all" : ""}`
    : undefined;
}

export function multiSelectOptionText(option: MultiSelectOption) {
  const label = typeof option.label === "string" ? option.label : "";
  return [option.value, label, option.title ?? ""].filter(Boolean).join(" ");
}

export function summarizeMultiFilter(
  label: string,
  value: Record<string, FilterBarMultiFilterMode>,
): string {
  const includeCount = Object.values(value).filter((mode) => mode === "include").length;
  const excludeCount = Object.values(value).filter((mode) => mode === "exclude").length;

  if (includeCount === 0 && excludeCount === 0) {
    return label;
  }

  const counts = [
    includeCount > 0 ? `+${includeCount}` : null,
    excludeCount > 0 ? `-${excludeCount}` : null,
  ].filter(Boolean);

  return `${label} ${counts.join(" ")}`;
}

export function useDebouncedMultiDraft(
  value: Record<string, FilterBarMultiFilterMode>,
  onChange: (value: Record<string, FilterBarMultiFilterMode>) => void,
  { transient = false }: { transient?: boolean } = {},
) {
  const { autoSubmit } = useContext(FilterBarContext);
  const [draft, setDraft] = useState(value);
  // Hosts may rebuild an equal value on every render, which must not restart the debounce.
  const [applied, setApplied] = useState(value);
  const latestOnChange = useRef(onChange);

  if (!sameMultiFilterValue(applied, value)) {
    setApplied(value);
    setDraft(value);
  }

  useEffect(() => {
    latestOnChange.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (sameMultiFilterValue(draft, applied)) return;

    if (!autoSubmit) {
      latestOnChange.current(draft);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      if (transient) setDraft(applied);
      latestOnChange.current(draft);
    }, FILTER_INPUT_DEBOUNCE_MS);

    return () => window.clearTimeout(timeoutId);
  }, [applied, autoSubmit, draft, transient]);

  return [draft, setDraft] as const;
}

function sameMultiFilterValue(
  a: Record<string, FilterBarMultiFilterMode>,
  b: Record<string, FilterBarMultiFilterMode>,
) {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

export function updateMultiFilterValue(
  current: Record<string, FilterBarMultiFilterMode>,
  optionValue: string,
  nextMode: FilterMode,
): Record<string, FilterBarMultiFilterMode> {
  const next = { ...current };

  if (nextMode === "neutral") {
    delete next[optionValue];
    return next;
  }

  if (nextMode === "include" || nextMode === "exclude") {
    next[optionValue] = nextMode;
  }

  return next;
}

export function nextFilterMode(mode: FilterMode): FilterMode {
  if (mode === "include") return "exclude";
  if (mode === "exclude") return "neutral";
  return "include";
}

// sizedIcon constrains a filter icon to `px`. A node icon (e.g. a lucide
// component, which otherwise renders at its own default 24px) is cloned with an
// explicit inline width/height — done in clicky-ui via a real style so it never
// depends on a Tailwind arbitrary class being generated in the consumer's build.
// A string (runtime/iconify) icon is returned as-is and sized by the wrapper's
// font-size. An existing inline size on the node wins (consumer override).
// <Icon> is sized through its width/height props: its `style` prop selects the
// plain/badge presentation, so an inline style object would turn it into a chip.
export function sizedIcon(icon: LabelIconSpec | undefined, px: number): LabelIconSpec | undefined {
  if (!isValidElement(icon)) return icon;
  if (icon.type === Icon) {
    const props = (icon as ReactElement<IconProps>).props;
    return cloneElement(icon as ReactElement<IconProps>, { width: props.width ?? props.height ?? px });
  }
  const el = icon as ReactElement<{ style?: CSSProperties }>;
  return cloneElement(el, {
    style: { width: `${px}px`, height: `${px}px`, ...el.props.style },
  });
}

// useComboboxLabelProps maps a filter to the Combobox `label`/`ariaLabel` (no
// visible label when the surrounding panel already titles the field): when the
// filter carries an `icon`, the icon replaces the inline text label (with the
// field name kept as tooltip + accessible name); otherwise the text label shows.
// clicky-ui owns the size (10px default) — the consumer supplies only the icon
// and its colour.
export function useComboboxLabelProps(filter: { icon?: LabelIconSpec; label: string }): {
  label?: ReactNode;
  ariaLabel?: string;
  menuPlacement?: "inline";
} {
  const { hideLabels, inlineMenus } = useContext(FilterBarContext);
  const placement = inlineMenus ? { menuPlacement: "inline" as const } : {};
  if (hideLabels) return { ariaLabel: filter.label, ...placement };
  if (filter.icon == null) return { label: filter.label, ...placement };
  return {
    label: (
      <span title={filter.label} className="inline-flex items-center text-[10px]">
        <LabelIcon icon={sizedIcon(filter.icon, 10)} className="normal-case" />
      </span>
    ),
    ariaLabel: filter.label,
    ...placement,
  };
}

export function lookupFieldWidthClass(grow: boolean) {
  return grow ? "min-w-[12rem] max-w-[18rem] flex-1" : "min-w-[11rem] max-w-[15rem] shrink-0";
}
