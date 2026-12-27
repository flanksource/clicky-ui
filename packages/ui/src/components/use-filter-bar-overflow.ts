import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { FilterBarFilter, FilterBarProps } from "./FilterBar";

const FILTER_BAR_GAP_PX = 8;
const FILTER_BAR_OVERFLOW_TRIGGER_ESTIMATE_PX = 44;

export function useFilterBarOverflow({
  filters,
  overflowMode,
  menuVariant,
  mobileCollapse,
}: {
  filters: FilterBarProps["filters"];
  overflowMode: NonNullable<FilterBarProps["overflowMode"]>;
  menuVariant: boolean;
  mobileCollapse: boolean;
}) {
  const allFilters = useMemo(() => {
    const configured = filters ?? [];
    return [
      ...configured.filter((filter) => filter.placement !== "overflow"),
      ...configured.filter((filter) => filter.placement === "overflow"),
    ];
  }, [filters]);
  const inlineFilterLimit = allFilters.findIndex(
    (filter) => filter.placement === "overflow",
  );
  const maximumInlineFilters =
    inlineFilterLimit === -1 ? allFilters.length : inlineFilterLimit;
  const hasForcedOverflow = maximumInlineFilters < allFilters.length;
  const responsiveOverflow =
    !menuVariant &&
    allFilters.length > 0 &&
    (overflowMode === "responsive" || mobileCollapse || hasForcedOverflow);
  const filterListRef = useRef<HTMLDivElement>(null);
  const overflowTriggerRef = useRef<HTMLButtonElement>(null);
  const filterNodeRefs = useRef(new Map<string, HTMLDivElement>());
  const filterWidthCache = useRef(new Map<string, number>());
  const filterKeys = useMemo(
    () =>
      allFilters
        .map((filter) => `${filter.key}:${filter.placement ?? "auto"}`)
        .join("\u0000"),
    [allFilters],
  );
  const [visibleFilterCount, setVisibleFilterCount] =
    useState(maximumInlineFilters);

  // Latest-value refs so measureOverflow can be a stable useCallback. Reading
  // the current values through refs sidesteps the closure-staleness problem
  // without putting array references in the dep list — which is what caused
  // the "Maximum update depth exceeded" cascade (allFilters in the deps made
  // measureOverflow change on every render → ResizeObserver effect re-ran →
  // setVisibleFilterCount fired → repeat).
  const allFiltersRef = useRef(allFilters);
  const responsiveOverflowRef = useRef(responsiveOverflow);
  const mobileCollapseRef = useRef(mobileCollapse);
  const maximumInlineFiltersRef = useRef(maximumInlineFilters);
  useLayoutEffect(() => {
    allFiltersRef.current = allFilters;
    responsiveOverflowRef.current = responsiveOverflow;
    mobileCollapseRef.current = mobileCollapse;
    maximumInlineFiltersRef.current = maximumInlineFilters;
  }, [allFilters, responsiveOverflow, mobileCollapse, maximumInlineFilters]);

  useLayoutEffect(() => {
    setVisibleFilterCount(
      responsiveOverflowRef.current && mobileCollapseRef.current
        ? 0
        : maximumInlineFiltersRef.current,
    );
  }, [filterKeys, mobileCollapse]);

  const measureOverflow = useCallback(() => {
    const current = allFiltersRef.current;
    const maximumInline = maximumInlineFiltersRef.current;
    if (!responsiveOverflowRef.current) {
      setVisibleFilterCount(current.length);
      return;
    }
    if (mobileCollapseRef.current) {
      setVisibleFilterCount(0);
      return;
    }

    const filterList = filterListRef.current;
    if (!filterList) return;

    // An unlaid-out bar (jsdom, display:none) has no row width. A laid-out row
    // whose flex-1 list is squeezed to 0px by search and range controls means
    // "no room", and must push every filter into the menu rather than bail.
    const rowWidth =
      filterList.parentElement?.getBoundingClientRect().width ?? 0;
    if (rowWidth <= 0) return;
    const availableWidth = Math.floor(filterList.getBoundingClientRect().width + unusedWidth(filterList, overflowTriggerRef.current));

    const nextVisible = measureVisibleFilters({
      filters: current,
      maximumInline,
      availableWidth,
      nodes: filterNodeRefs.current,
      widthCache: filterWidthCache.current,
      trigger: overflowTriggerRef.current,
    });
    setVisibleFilterCount((prev) =>
      prev === nextVisible ? prev : nextVisible,
    );
  }, []);

  useLayoutEffect(() => {
    measureOverflow();
  }, [measureOverflow]);

  useEffect(() => {
    if (!responsiveOverflow) return;

    const filterList = filterListRef.current;
    const trigger = overflowTriggerRef.current;
    const ResizeObserverCtor =
      typeof ResizeObserver === "undefined" ? null : ResizeObserver;

    if (!ResizeObserverCtor) {
      window.addEventListener("resize", measureOverflow);
      measureOverflow();
      return () => window.removeEventListener("resize", measureOverflow);
    }

    const observer = new ResizeObserverCtor(() => measureOverflow());
    if (filterList) observer.observe(filterList);
    // An emptied list does not grow with its row.
    if (filterList?.parentElement) observer.observe(filterList.parentElement);
    if (trigger) observer.observe(trigger);
    window.addEventListener("resize", measureOverflow);
    measureOverflow();

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measureOverflow);
    };
  }, [measureOverflow, responsiveOverflow, mobileCollapse]);

  const inlineEnd = Math.min(visibleFilterCount, maximumInlineFilters);
  const inlineFilters = responsiveOverflow
    ? allFilters.slice(0, inlineEnd)
    : allFilters;
  const overflowFilters = responsiveOverflow ? allFilters.slice(inlineEnd) : [];
  const setFilterNode = useCallback(
    (key: string, node: HTMLDivElement | null) => {
      if (!node) {
        filterNodeRefs.current.delete(key);
        return;
      }
      filterNodeRefs.current.set(key, node);
    },
    [],
  );

  return {
    allFilters,
    inlineFilters,
    overflowFilters,
    filterListRef,
    overflowTriggerRef,
    setFilterNode,
  };
}

/**
 * The room beside a list whose filters are all in the menu: with nothing in it the list takes none, so its own width
 * would keep them there however wide the row grows.
 */
function unusedWidth(filterList: HTMLElement, trigger: HTMLElement | null): number {
  // What follows the list in the row is the menu's trigger, then the controls at the row's end.
  const after = filterList.nextElementSibling?.nextElementSibling;
  if (filterList.childElementCount > 0 || !trigger || !after) return 0;
  return Math.max(0, after.getBoundingClientRect().left - trigger.getBoundingClientRect().right - FILTER_BAR_GAP_PX);
}

function measureVisibleFilters({
  filters,
  maximumInline,
  availableWidth,
  nodes,
  widthCache,
  trigger,
}: {
  filters: FilterBarFilter[];
  maximumInline: number;
  availableWidth: number;
  nodes: Map<string, HTMLDivElement>;
  widthCache: Map<string, number>;
  trigger: HTMLButtonElement | null;
}) {
  const widths = filters.slice(0, maximumInline).map((filter) => {
    const node = nodes.get(filter.key);
    const measured = node?.getBoundingClientRect().width ?? 0;
    if (measured > 0) {
      const width = Math.ceil(measured);
      widthCache.set(filter.key, width);
      return width;
    }
    return widthCache.get(filter.key) ?? estimateFilterWidth(filter);
  });

  const triggerWidth = Math.ceil(
    trigger?.getBoundingClientRect().width ??
      FILTER_BAR_OVERFLOW_TRIGGER_ESTIMATE_PX,
  );
  const triggerGap = triggerWidth > 0 ? FILTER_BAR_GAP_PX : 0;
  const allInlineWidth = sumFilterWidths(widths);
  const forcedOverflow = maximumInline < filters.length;
  return !forcedOverflow && allInlineWidth <= availableWidth
    ? maximumInline
    : calculateVisibleFilterCount(
        widths,
        Math.max(0, availableWidth - triggerWidth - triggerGap),
      );
}

function calculateVisibleFilterCount(widths: number[], availableWidth: number) {
  if (widths.length === 0) return 0;

  let used = 0;
  let count = 0;
  for (const width of widths) {
    const nextUsed = used + (count > 0 ? FILTER_BAR_GAP_PX : 0) + width;
    if (nextUsed > availableWidth) break;
    used = nextUsed;
    count += 1;
  }
  return count;
}

function sumFilterWidths(widths: number[]) {
  if (widths.length === 0) return 0;
  return (
    widths.reduce((total, width) => total + width, 0) +
    (widths.length - 1) * FILTER_BAR_GAP_PX
  );
}

function estimateFilterWidth(filter: FilterBarFilter) {
  if (filter.kind === "boolean")
    return Math.max(88, filter.label.length * 8 + 40);
  // Multi renders as a combobox field (min-w-[11rem] ≈ 176px); nested keeps
  // its compact trigger button.
  if (filter.kind === "multi" || filter.kind === "tree") return 176;
  if (filter.kind === "nested-multi") return 136;
  if (filter.kind === "workload") return 224;
  if (filter.kind === "number" || filter.kind === "duration") return 152;
  return Math.max(144, filter.label.length * 8 + 96);
}
