import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { FilterPill } from "../data/FilterPill";
import { Icon, type LabelIconSpec } from "../data/Icon";
import { UiChevronDown, UiChevronRight, UiChevronUp, UiSearch } from "../icons";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { FILTER_INPUT_DEBOUNCE_MS } from "./filter-bar-context";
import { AnchoredFilterDialog } from "./filter-bar-dialog";
import {
  multiSelectOptionText,
  nextFilterMode,
  summarizeMultiFilter,
  updateMultiFilterValue,
  useDebouncedMultiDraft,
  type FilterBarMultiFilterMode,
} from "./filter-bar-field-utils";
import { useAnchoredPopup } from "./filter-bar-popup";
import type { MultiSelectOption } from "./MultiSelect";

export type FilterBarNestedMultiGroup = {
  /** Stable group id. */
  groupKey: string;
  /** Optional visible group label. */
  label?: string;
  /** Options in this group. */
  options: MultiSelectOption[];
  /** Called when the group is opened, for options that are loaded on demand. Such a group opens on a click, not on hover. */
  onOpen?: () => void;
  /** Shows that `options` are still being loaded. */
  loading?: boolean;
  /** Why `options` could not be loaded. */
  error?: string;
  /** Invoked (debounced) with the text typed in the group's search box; the host adds what it finds to `options`. */
  onSearch?: (query: string) => void;
  /** Lets typed text be chosen: returns the option value it stands for. */
  customValue?: (text: string) => string;
};

export type FilterBarNestedMultiFilter = {
  key: string;
  /** Renders grouped include/exclude chips. */
  kind: "nested-multi";
  label: string;
  /** Leading glyph shown before the label: a runtime icon name or a node. */
  icon?: LabelIconSpec;
  description?: string;
  // Same wire shape as FilterBarMultiFilter so consumers can swap kinds
  // without changing their state slot.
  value: Record<string, FilterBarMultiFilterMode>;
  groups: FilterBarNestedMultiGroup[];
  /** Called when the menu opens, for groups that are loaded on demand. */
  onOpen?: () => void;
  /** Shows that `groups` are still being loaded. */
  loading?: boolean;
  /** Why `groups` could not be loaded. */
  error?: string;
  /** Invoked (debounced) with the text typed in the group search box; the host adds what it finds to `groups`. */
  onSearch?: (query: string) => void;
  /** Lets text typed in the group search box be chosen as a value itself. */
  allowCustomValue?: boolean;
  onChange: (value: Record<string, FilterBarMultiFilterMode>) => void;
  disabled?: boolean;
  className?: string;
};

/** Lists longer than this get a search box. */
const SEARCH_FROM = 7;

const includesText = (text: string, query: string) => text.toLowerCase().includes(query.trim().toLowerCase());

/** The group a panel starts with: the first, unless its options are loaded only when it is asked for. */
const firstShown = (groups: FilterBarNestedMultiGroup[]) => (groups[0]?.onOpen ? undefined : groups[0]);

/** Calls onOpen once for each key that opens. */
function useOpened(key: string | undefined, onOpen: (() => void) | undefined) {
  const latest = useRef(onOpen);
  useEffect(() => {
    latest.current = onOpen;
  }, [onOpen]);
  useEffect(() => {
    if (key === undefined) return;
    latest.current?.();
  }, [key]);
}

function MenuSearch({ label, value, onChange, onSearch }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSearch?: (query: string) => void;
}) {
  const latest = useRef(onSearch);
  useEffect(() => {
    latest.current = onSearch;
  }, [onSearch]);
  const query = value.trim();
  useEffect(() => {
    if (!query) return;
    const timer = window.setTimeout(() => latest.current?.(query), FILTER_INPUT_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);
  return (
    <div className="mb-2 flex items-center gap-2 rounded-md border border-input bg-background px-2">
      <Icon icon={UiSearch} className="shrink-0 text-muted-foreground" />
      <input
        type="search"
        aria-label={label}
        placeholder="Search or type"
        className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-placeholder"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function CustomValueRow({ text, onUse }: { text: string; onUse: () => void }) {
  return (
    <button type="button" className="block w-full truncate rounded-md px-1.5 py-1 text-left text-sm text-primary hover:bg-accent/50" onClick={onUse}>
      Use “{text}”
    </button>
  );
}

function MenuStatus({ loading, error, empty }: { loading: boolean | undefined; error: string | undefined; empty: string | false }) {
  if (error) return <div role="alert" className="px-2 py-3 text-sm text-destructive">{error}</div>;
  if (loading) return <div role="status" className="px-2 py-3 text-sm text-muted-foreground">Loading…</div>;
  return empty ? <div role="status" className="px-2 py-3 text-sm text-muted-foreground">{empty}</div> : null;
}

export function NestedMultiFilterPanel({
  filter,
  chrome = "full",
}: {
  filter: FilterBarNestedMultiFilter;
  chrome?: "full" | "embedded";
}) {
  const [activeGroup, setActiveGroup] = useState<string | null>(
    firstShown(filter.groups)?.groupKey ?? null,
  );
  const [draft, setDraft] = useDebouncedMultiDraft(
    filter.value,
    filter.onChange,
  );
  const controls = (
    <NestedMultiControls {...{ filter, chrome, activeGroup, setActiveGroup, draft, setDraft }} />
  );
  if (chrome === "embedded") return controls;
  return (
    <dialog open aria-label={filter.label} className="relative inset-auto m-0 w-fit bg-transparent p-0">
      {controls}
    </dialog>
  );
}

export function NestedMultiFilterField({
  filter,
  grow,
}: {
  filter: FilterBarNestedMultiFilter;
  grow: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [draft, setDraft] = useDebouncedMultiDraft(
    filter.value,
    filter.onChange,
  );

  const popup = useAnchoredPopup(open, (next) => {
    setOpen(next);
    if (!next) setActiveGroup(null);
  });

  const summary = summarizeMultiFilter(filter.label, draft);
  return (
    <div
      title={filter.description}
      className={cn(
        "inline-flex min-w-0",
        grow ? "min-w-[8rem] max-w-[12rem] flex-1" : "shrink-0",
        filter.disabled && "opacity-60",
        filter.className,
      )}
    >
      <Button
        ref={popup.refs.setReference as Ref<HTMLButtonElement>}
        type="button"
        variant="outline"
        size="sm"
        aria-label={`${filter.label} filter`}
        disabled={filter.disabled}
        className={cn(
          "min-w-0 gap-2 font-normal",
          grow
            ? "w-full max-w-[12rem] justify-between"
            : "w-auto max-w-[8.5rem] px-2.5",
          summary === filter.label && "text-muted-foreground",
        )}
        {...popup.getReferenceProps()}
      >
        <span className="truncate">{summary}</span>
        <Icon
          icon={open ? UiChevronUp : UiChevronDown}
          className="text-muted-foreground"
        />
      </Button>

      {open && (
        <AnchoredFilterDialog popup={popup} label={filter.label} className="bg-transparent p-0">
          <NestedMultiControls
            {...{ filter, activeGroup, setActiveGroup, draft, setDraft }}
            chrome="popover"
          />
        </AnchoredFilterDialog>
      )}
    </div>
  );
}

function NestedMultiControls({
  filter, chrome, activeGroup, setActiveGroup, draft, setDraft,
}: {
  filter: FilterBarNestedMultiFilter;
  chrome: "full" | "embedded" | "popover";
  activeGroup: string | null;
  setActiveGroup: (group: string | null) => void;
  draft: FilterBarNestedMultiFilter["value"];
  setDraft: (value: FilterBarNestedMultiFilter["value"]) => void;
}) {
  const [query, setQuery] = useState("");
  const [valueSearch, setValueSearch] = useState({ group: "", query: "" });
  const groups = filter.groups;
  useOpened(filter.key, filter.onOpen);
  const embedded = chrome === "embedded";
  const activeGroupData = useMemo(
    () =>
      groups.find((group) => group.groupKey === activeGroup) ??
      (chrome === "popover" ? undefined : firstShown(groups)) ??
      null,
    [groups, activeGroup, chrome],
  );

  useOpened(activeGroupData?.groupKey, activeGroupData?.onOpen);
  const valueQuery = valueSearch.group === activeGroupData?.groupKey ? valueSearch.query : "";

  const selectedByGroup = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const group of groups) {
      let n = 0;
      for (const option of group.options) {
        if (draft[option.value]) n += 1;
      }
      counts[group.groupKey] = n;
    }
    return counts;
  }, [groups, draft]);

  const sortedGroups = useMemo(() => {
    const selected: typeof groups = [];
    const rest: typeof groups = [];
    for (const group of groups) {
      if ((selectedByGroup[group.groupKey] ?? 0) > 0) selected.push(group);
      else rest.push(group);
    }
    return [...selected, ...rest];
  }, [groups, selectedByGroup]);
  const shownGroups = sortedGroups.filter((group) => includesText(group.label ?? group.groupKey, query));
  const shownOptions = (activeGroupData?.options ?? []).filter((option) => includesText(multiSelectOptionText(option), valueQuery));
  const locked = new Set(groups.flatMap((group) => group.options.filter((option) => option.disabled).map((option) => option.value)));
  const clearable = Object.keys(draft).filter((value) => !locked.has(value));
  const include = (value: string) => setDraft({ ...draft, [value]: "include" });

  const clearGroup = (groupKey: string) => {
    const group = groups.find((g) => g.groupKey === groupKey);
    if (!group) return;
    const next = { ...draft };
    for (const option of group.options) {
      if (!option.disabled) delete next[option.value];
    }
    setDraft(next);
  };

  return (
    <div className="flex">
      <div
        data-filter-panel-chrome={chrome === "popover" ? undefined : chrome}
        className={cn(
          "min-w-[14rem] max-w-[16rem] text-popover-foreground",
          embedded
            ? "p-0"
            : "rounded-md border border-border bg-popover p-2 shadow-black/5",
          chrome === "popover" ? "shadow-lg" : !embedded && "shadow-sm",
        )}
      >
        {!embedded && (
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {filter.label}
            </div>
            <button
              type="button"
              className="text-[10px] text-primary disabled:text-muted-foreground"
              onClick={() => setDraft(Object.fromEntries(Object.entries(draft).filter(([value]) => locked.has(value))))}
              disabled={clearable.length === 0}
            >
              Clear all
            </button>
          </div>
        )}

        {(filter.onSearch || filter.allowCustomValue || groups.length > SEARCH_FROM) && (
          <MenuSearch label={`Search ${filter.label}`} value={query} onChange={setQuery} {...(filter.onSearch ? { onSearch: filter.onSearch } : {})} />
        )}
        <div className="max-h-72 space-y-0.5 overflow-auto">
          {shownGroups.map((group) => {
            const selected = selectedByGroup[group.groupKey] ?? 0;
            const isActive = group.groupKey === activeGroup;
            return (
              <button
                type="button"
                key={group.groupKey}
                // Pointing at a group on the way to another must not load it.
                {...(group.onOpen
                  ? { "aria-expanded": group.groupKey === activeGroupData?.groupKey }
                  : { onMouseEnter: () => setActiveGroup(group.groupKey), onFocus: () => setActiveGroup(group.groupKey) })}
                onClick={() => setActiveGroup(group.groupKey)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowRight") {
                    event.preventDefault();
                    setActiveGroup(group.groupKey);
                  }
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 py-0.5 text-left text-sm",
                  "hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none",
                  isActive && "bg-accent/60",
                )}
              >
                <span className="min-w-0 flex-1 truncate" title={group.label ?? group.groupKey}>
                  {group.label ?? group.groupKey}
                </span>
                {selected > 0 && (
                  <span className="rounded-full bg-primary/15 px-1.5 text-[10px] font-medium text-primary">
                    {group.onOpen ? selected : `${selected}/${group.options.length}`}
                  </span>
                )}
                <Icon
                  icon={UiChevronRight}
                  className="shrink-0 text-muted-foreground"
                />
              </button>
            );
          })}
          {filter.allowCustomValue && query.trim() && !groups.some((group) => group.groupKey === query.trim()) && (
            <CustomValueRow text={query.trim()} onUse={() => { include(query.trim()); setQuery(""); }} />
          )}
          <MenuStatus {...{ loading: filter.loading, error: filter.error }} empty={shownGroups.length === 0 && (query ? "No matches" : "No groups")} />
        </div>
      </div>

      {activeGroupData && (
        <div
          onMouseEnter={() => setActiveGroup(activeGroupData.groupKey)}
          className={cn(
            "ml-1.5 min-w-[16rem] max-w-[20rem] rounded-md border border-border bg-popover p-2 text-popover-foreground shadow-black/5",
            chrome === "popover" ? "shadow-lg" : "shadow-sm",
          )}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="min-w-0 truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {activeGroupData.label ?? activeGroupData.groupKey}
            </div>
            <button
              type="button"
              className="text-[10px] text-primary disabled:text-muted-foreground"
              onClick={() => clearGroup(activeGroupData.groupKey)}
              disabled={!activeGroupData.options.some((option) => draft[option.value] && !option.disabled)}
            >
              Clear
            </button>
          </div>

          {(activeGroupData.onSearch || activeGroupData.customValue || activeGroupData.options.length > SEARCH_FROM) && (
            <MenuSearch
              key={activeGroupData.groupKey}
              label={`Search ${activeGroupData.label ?? activeGroupData.groupKey} values`}
              value={valueQuery}
              onChange={(next) => setValueSearch({ group: activeGroupData.groupKey, query: next })}
              {...(activeGroupData.onSearch ? { onSearch: activeGroupData.onSearch } : {})}
            />
          )}
          <div className="max-h-72 space-y-0.5 overflow-auto">
            {shownOptions.map((option) => {
              const mode = draft[option.value] ?? "neutral";
              const title = option.title ?? multiSelectOptionText(option);
              return (
                <button
                  type="button"
                  key={option.value}
                  data-filter-option={option.value}
                  disabled={option.disabled}
                  className="block w-full rounded-md px-1.5 py-0.5 text-left hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none disabled:opacity-60"
                  onClick={() =>
                    setDraft(
                      updateMultiFilterValue(
                        draft,
                        option.value,
                        nextFilterMode(mode),
                      ),
                    )
                  }
                  onKeyDown={(event) => {
                    if (event.key === "ArrowLeft") {
                      event.preventDefault();
                      setActiveGroup(null);
                    }
                  }}
                >
                  <FilterPill
                    interactive={false}
                    className="w-full justify-between"
                    label={renderNestedOptionLabel(
                      option,
                      activeGroupData.groupKey,
                    )}
                    mode={mode}
                    title={option.disabled && option.description ? option.description : title}
                    togglePosition="right"
                    {...(option.count !== undefined ? { count: option.count } : {})}
                    onModeChange={(next) =>
                      setDraft(
                        updateMultiFilterValue(draft, option.value, next),
                      )
                    }
                  />
                </button>
              );
            })}
            {activeGroupData.customValue && valueQuery.trim() && !activeGroupData.options.some((option) => option.value === activeGroupData.customValue!(valueQuery.trim())) && (
              <CustomValueRow
                text={valueQuery.trim()}
                onUse={() => {
                  include(activeGroupData.customValue!(valueQuery.trim()));
                  setValueSearch({ group: "", query: "" });
                }}
              />
            )}
            <MenuStatus {...{ loading: activeGroupData.loading, error: activeGroupData.error }} empty={shownOptions.length === 0 && (valueQuery ? "No matches" : "No values")} />
          </div>
        </div>
      )}
    </div>
  );
}

function renderNestedOptionLabel(
  option: MultiSelectOption,
  groupKey: string,
): ReactNode {
  // If the option label already strips the key prefix, use it. Otherwise
  // strip it here so the inner panel doesn't repeat the key on every row.
  if (typeof option.label === "string") {
    const prefix = `${groupKey}=`;
    if (option.label.startsWith(prefix))
      return option.label.slice(prefix.length);
    return option.label;
  }
  return option.label ?? option.value;
}
