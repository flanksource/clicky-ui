import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { FilterPill } from "../data/FilterPill";
import { Icon, LabelIcon, type LabelIconSpec } from "../data/Icon";
import { UiSearch } from "../icons";
import { cn } from "../lib/utils";
import { Combobox, type ComboboxOption } from "./Combobox";
import { FilterBarContext } from "./filter-bar-context";
import {
  lookupFieldWidthClass,
  mergeMultiSelectOptions,
  multiSelectOptionText,
  nextFilterMode,
  updateMultiFilterValue,
  useComboboxLabelProps,
  useDebouncedMultiDraft,
  type FilterBarMultiFilterMode,
} from "./filter-bar-field-utils";
import type { MultiSelectOption } from "./MultiSelect";

export type { FilterBarMultiFilterMode } from "./filter-bar-field-utils";

export type FilterBarMultiFilter = {
  key: string;
  /** Renders include/exclude chips for each option. */
  kind: "multi";
  label: string;
  /** Leading glyph shown before the label: a runtime icon name or a node. */
  icon?: LabelIconSpec;
  description?: string;
  /** Map of option value to include/exclude state. */
  value: Record<string, FilterBarMultiFilterMode>;
  /** Available chip options. When `truncated`, this is only the head set. */
  options: MultiSelectOption[];
  onChange: (value: Record<string, FilterBarMultiFilterMode>) => void;
  /** Ghost text shown in the field when no options are selected. */
  placeholder?: string;
  /**
   * True when more options exist than are in `options` (the option set was
   * capped server-side). Renders an "… and N more" hint and, with `onSearch`,
   * lets the user search the full set.
   */
  truncated?: boolean;
  /** True distinct count behind a truncated option set; drives the "N more" label. */
  total?: number;
  /**
   * Optional async fetch invoked (debounced) as the user types in the option
   * search box. Returns the options matching the query, which are merged into
   * the displayed list so values beyond the head become selectable. When
   * absent, the search box filters the static `options` client-side only.
   */
  onSearch?: (query: string) => Promise<MultiSelectOption[]> | void;
  /**
   * Identifies what `onSearch` searches, such as an endpoint and source. When it
   * changes, earlier matches are dropped and an open list is searched again.
   */
  searchScope?: string;
  /** Called when the option list opens, for options that are loaded on demand. */
  onOpen?: () => void;
  /** Shows that `options` are still being loaded. */
  loading?: boolean;
  /** Why `options` could not be loaded, shown under the list. */
  error?: string;
  /**
   * Lets the user commit a value absent from `options` (a free-typed name or a
   * `*` wildcard). The option search box stays visible and an "Add" row appears
   * when the query matches no listed option; committed customs pin to the top so
   * they stay toggleable. Use for MatchItem-style filters (table/login patterns).
   */
  allowCustomValue?: boolean;
  /**
   * For a picker whose host moves each choice elsewhere: once `onChange` has a
   * choice, the field goes back to `value` rather than keep showing it.
   */
  transient?: boolean;
  disabled?: boolean;
  className?: string;
};

const NO_SEARCH = { query: "", options: [] as MultiSelectOption[], loading: false };

function moreOptionsHint({ options, truncated, total }: FilterBarMultiFilter, searchable: boolean) {
  const more = truncated && total ? total - options.length : 0;
  return more > 0
    ? `… and ${more.toLocaleString()} more${searchable ? " — type to search all" : ""}`
    : undefined;
}

// MultiFilterField renders a "multi" filter as a tristate Combobox so the bar
// stays one control family with the lookup fields: same shell, inline label,
// typeahead input, and portaled listbox of FilterPill rows.
export function MultiFilterField({
  filter,
  grow,
}: {
  filter: FilterBarMultiFilter;
  grow: boolean;
}) {
  const [draft, setDraft] = useDebouncedMultiDraft(filter.value, filter.onChange, {
    transient: Boolean(filter.transient),
  });
  // Server-search state: the matches for the active query (they replace the
  // head while searching), plus the in-flight flag. Combobox owns the 250ms
  // debounce; this adapter only resolves the Promise, latest query wins.
  const { searchScope } = filter;
  const [search, setSearch] = useState({ ...NO_SEARCH, scope: searchScope });
  const { query: activeQuery, options: searchOptions, loading } =
    search.scope === searchScope ? search : NO_SEARCH;
  const latestSearch = useRef(0);

  // Read through a ref: Combobox restarts its debounce when it is given a new
  // search function, so a host that re-renders often would never be searched.
  const latestOnSearch = useRef(filter.onSearch);
  useEffect(() => {
    latestOnSearch.current = filter.onSearch;
  }, [filter.onSearch]);
  const searchable = filter.onSearch !== undefined;
  // A new scope is a new function, so Combobox searches it if it is open.
  const handleSearch = useCallback(
    (query: string) => {
      const id = ++latestSearch.current;
      const finish = (options: MultiSelectOption[]) => {
        if (latestSearch.current === id) setSearch({ scope: searchScope, query, options, loading: false });
      };
      if (!query) {
        finish([]);
        return;
      }
      setSearch((current) => ({
        scope: searchScope,
        query,
        options: current.scope === searchScope ? current.options : [],
        loading: true,
      }));
      Promise.resolve(latestOnSearch.current?.(query))
        .then((opts) => finish(Array.isArray(opts) ? opts : []))
        .catch(() => finish([]));
    },
    [searchScope],
  );

  // allowCustomValue: any toggled value absent from `options` (a free-typed name
  // or a `*` wildcard) is synthesised as a pinned option so it renders and stays
  // toggleable across reopens.
  const allowCustomValue = Boolean(filter.allowCustomValue);
  const baseOptions = useMemo(() => {
    if (!allowCustomValue) return filter.options;
    const known = new Set(filter.options.map((o) => o.value));
    const pinned = Object.keys(draft)
      .filter((v) => !known.has(v))
      .map((v) => ({ value: v, label: v }));
    return mergeMultiSelectOptions(pinned, filter.options);
  }, [allowCustomValue, filter.options, draft]);

  // Server search active → the matches REPLACE the head, but any head option
  // the user has already toggled (include/exclude) stays pinned so their
  // selection remains visible and changeable. Selected first, then matches.
  // Without a query (or without onSearch) the head set renders and Combobox
  // client-filters it.
  const visibleOptions = useMemo(() => {
    if (!searchable || !activeQuery) return baseOptions;
    const selectedHead = baseOptions.filter((o) => draft[o.value] !== undefined);
    return mergeMultiSelectOptions(selectedHead, searchOptions);
  }, [searchable, activeQuery, baseOptions, searchOptions, draft]);

  const footer = filter.error ? (
    <span role="alert" className="text-destructive">{filter.error}</span>
  ) : activeQuery ? undefined : (
    moreOptionsHint(filter, searchable)
  );

  return (
    <Combobox
      multiple
      tristate
      {...useComboboxLabelProps(filter)}
      options={toComboboxOptions(visibleOptions)}
      value={draft}
      onChange={setDraft}
      allowCustomValue={allowCustomValue}
      size="sm"
      className={cn(lookupFieldWidthClass(grow), filter.className)}
      {...(filter.placeholder !== undefined ? { placeholder: filter.placeholder } : {})}
      loading={loading || Boolean(filter.loading)}
      {...(searchable ? { onSearch: handleSearch } : {})}
      {...(filter.onOpen !== undefined ? { onOpen: filter.onOpen } : {})}
      {...(filter.disabled !== undefined ? { disabled: filter.disabled } : {})}
      {...(footer !== undefined ? { footer } : {})}
    />
  );
}

function toComboboxOptions(options: MultiSelectOption[]): ComboboxOption[] {
  return options.map((option) => {
    const title = option.title ?? multiSelectOptionText(option);
    return {
      value: option.value,
      // A node label (e.g. an icon + text span) can't render as the combobox's
      // option row or closed summary, so fall back to the option's title text —
      // the human-readable label — instead of the raw value.
      label: typeof option.label === "string" ? option.label : title,
      title,
      ...(option.description !== undefined ? { description: option.description } : {}),
      ...(option.selectedLabel !== undefined ? { selectedLabel: option.selectedLabel } : {}),
      ...(option.icon !== undefined ? { icon: option.icon } : {}),
      ...(option.disabled !== undefined ? { disabled: option.disabled } : {}),
      // MultiFilterField's Combobox always renders tristate, so the option
      // row is a FilterPill: `count` becomes its leading badge (`trailing` is
      // ignored in tristate mode).
      ...(option.count !== undefined ? { count: option.count } : {}),
    };
  });
}

export type TriStateMultiSelectProps = {
  /** Trigger label and popover heading. */
  label: string;
  /** Map of option value → include/exclude. Neutral options are absent. */
  value: Record<string, FilterBarMultiFilterMode>;
  onChange: (value: Record<string, FilterBarMultiFilterMode>) => void;
  /** Chip options. When `truncated`, this is only the head set. */
  options: MultiSelectOption[];
  icon?: LabelIconSpec;
  description?: string;
  truncated?: boolean;
  total?: number;
  onSearch?: (query: string) => Promise<MultiSelectOption[]> | void;
  /** Allow committing free-typed / `*`-wildcard values absent from `options`. */
  allowCustomValue?: boolean;
  disabled?: boolean;
  className?: string;
  /** Fill the available width (form field) vs. shrink to content. Default true. */
  grow?: boolean;
};

const FORM_CONTEXT = { autoSubmit: false, compact: false };

// TriStateMultiSelect is the standalone include/exclude/neutral multi-select used
// by FilterBar's "multi" kind, exposed for hand-written forms. It renders a
// tristate combobox whose rows cycle neutral → include → exclude. It commits
// changes immediately (autoSubmit:false) since a controlled form owns the value.
export function TriStateMultiSelect({ grow = true, ...rest }: TriStateMultiSelectProps) {
  const filter: FilterBarMultiFilter = { key: rest.label, kind: "multi", ...rest };
  return (
    <FilterBarContext.Provider value={FORM_CONTEXT}>
      <MultiFilterField filter={filter} grow={grow} />
    </FilterBarContext.Provider>
  );
}

// MultiFilterPanel is the always-open embedded form of the multi filter (the
// FilterBarFilterPanel / DataTable column-popover surface). Unlike the inline
// field it is a panel, not an input, so it keeps the FilterPill row list — unless
// the filter searches or takes typed values, which need the field's input.
export function MultiFilterPanel({
  filter,
  chrome = "full",
}: MultiFilterPanelProps) {
  const Panel = filter.onSearch || filter.allowCustomValue ? MultiFilterSearchPanel : MultiFilterListPanel;
  return <Panel filter={filter} chrome={chrome} />;
}

type MultiFilterPanelProps = {
  filter: FilterBarMultiFilter;
  chrome?: "full" | "embedded";
};

function multiFilterPanelClass(embedded: boolean) {
  return cn(
    "min-w-[18rem] max-w-[22rem] text-popover-foreground",
    embedded
      ? "p-0"
      : "rounded-md border border-border bg-popover p-2 shadow-sm shadow-black/5",
  );
}

function MultiFilterSearchPanel({ filter, chrome }: MultiFilterPanelProps) {
  const context = useContext(FilterBarContext);
  const inline = useMemo(() => ({ ...context, hideLabels: true, inlineMenus: true }), [context]);
  const embedded = chrome === "embedded";
  return (
    <div data-filter-panel-chrome={chrome} className={multiFilterPanelClass(embedded)}>
      {!embedded && (
        <div className="mb-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {filter.label}
        </div>
      )}
      <FilterBarContext.Provider value={inline}>
        <MultiFilterField filter={filter} grow />
      </FilterBarContext.Provider>
    </div>
  );
}

function MultiFilterListPanel({ filter, chrome }: MultiFilterPanelProps) {
  const [optionQuery, setOptionQuery] = useState("");
  const [draft, setDraft] = useDebouncedMultiDraft(filter.value, filter.onChange, {
    transient: Boolean(filter.transient),
  });
  const hint = optionQuery ? undefined : moreOptionsHint(filter, false);
  const showOptionFilter = filter.options.length > 7;
  const embedded = chrome === "embedded";
  // The panel is mounted when its menu opens, and is always open itself.
  const openOnMount = useRef(filter.onOpen);
  useEffect(() => {
    openOnMount.current?.();
  }, []);
  const visibleOptions = useMemo(() => {
    const query = optionQuery.trim().toLowerCase();
    if (!query) return filter.options;
    return filter.options.filter((option) =>
      multiSelectOptionText(option).toLowerCase().includes(query),
    );
  }, [filter.options, optionQuery]);

  return (
    <div
      data-filter-panel-chrome={chrome}
      className={multiFilterPanelClass(embedded)}
    >
      {!embedded && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            {filter.label}
          </div>
          <button
            type="button"
            className="text-[10px] text-primary disabled:text-muted-foreground"
            onClick={() => setDraft({})}
            disabled={Object.keys(draft).length === 0}
          >
            Clear all
          </button>
        </div>
      )}

      {showOptionFilter && (
        <div className="mb-2 flex items-center gap-2 rounded-md border border-input bg-background px-2">
          <Icon icon={UiSearch} className="shrink-0 text-muted-foreground" />
          <input
            type="search"
            aria-label={`Filter ${filter.label} options`}
            className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-placeholder"
            placeholder={`Filter ${filter.label.toLowerCase()}`}
            value={optionQuery}
            onChange={(event) => setOptionQuery(event.target.value)}
          />
        </div>
      )}

      <div className="max-h-72 space-y-0.5 overflow-auto">
        {visibleOptions.map((option) => {
          const mode = draft[option.value] ?? "neutral";
          const title = option.title ?? multiSelectOptionText(option);

          return (
            <button
              key={option.value}
              type="button"
              data-filter-option={option.value}
              className="block w-full rounded-md px-1.5 py-0.5 hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none"
              onClick={() =>
                setDraft(updateMultiFilterValue(draft, option.value, nextFilterMode(mode)))
              }
            >
              <FilterPill
                className="w-full justify-between"
                interactive={false}
                label={
                  <span className="inline-flex min-w-0 items-start gap-1.5">
                    <LabelIcon icon={option.icon} className="mt-0.5 shrink-0 text-sm text-muted-foreground" />
                    <span className="min-w-0 text-left">
                      <span className="block truncate">{option.label}</span>
                      {option.description && (
                        <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground">
                          {option.description}
                        </span>
                      )}
                    </span>
                  </span>
                }
                mode={mode}
                title={title}
                togglePosition="right"
                {...(option.count !== undefined ? { count: option.count } : {})}
                onModeChange={(next) => setDraft(updateMultiFilterValue(draft, option.value, next))}
              />
            </button>
          );
        })}
        {filter.error && (
          <div role="alert" className="px-2 py-3 text-sm text-destructive">{filter.error}</div>
        )}
        {visibleOptions.length === 0 && !filter.error && (
          <div role="status" className="px-2 py-3 text-sm text-muted-foreground">
            {filter.loading ? "Loading options…" : "No options found"}
          </div>
        )}
        {hint && <div className="px-2 py-1.5 text-xs text-muted-foreground">{hint}</div>}
      </div>
    </div>
  );
}
