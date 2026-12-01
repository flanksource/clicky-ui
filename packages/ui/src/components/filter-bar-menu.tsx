import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { FloatingFocusManager, FloatingPortal } from "@floating-ui/react";
import { Icon, LabelIcon } from "../data/Icon";
import { UiChevronDown, UiChevronRight, UiChevronUp, UiFilter } from "../icons";
import { cn } from "../lib/utils";
import { Button } from "./button";
import type { FilterBarFilter } from "./FilterBar";
import { sizedIcon } from "./filter-bar-field-utils";
import { useAnchoredPopup } from "./filter-bar-popup";
import {
  clearFilterBarFilter,
  isFilterBarFilterActive,
} from "./filter-bar-utils";

export type FilterBarMenuProps = {
  /** The filters as edited in the menu: their values are the staged, not yet applied, ones. */
  filters: FilterBarFilter[];
  /** How many filters are active in the bar itself, shown on the trigger. */
  activeCount: number;
  /** Renders the value editor for the filter picked on the left. */
  renderPanel: (filter: FilterBarFilter) => ReactNode;
  /** Fires on every open and close, so the host can drop edits that were never applied. */
  onOpenChange: (open: boolean) => void;
  /** Commits the edited values. The menu closes right after. */
  onApply: () => void;
  applyLabel: string;
  isPending: boolean;
};

/**
 * `FilterBar`'s `variant="menu"` surface: one "Filter" dropdown whose left column
 * lists every filter and whose right column edits the picked filter's value.
 *
 * Edits are staged: nothing reaches the filters until Apply, and closing the menu
 * any other way discards them.
 */
export function FilterBarMenu({
  filters,
  activeCount,
  renderPanel,
  onOpenChange,
  onApply,
  applyLabel,
  isPending,
}: FilterBarMenuProps) {
  const [open, setOpenState] = useState(false);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const baseId = useId();
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const setOpen = (next: boolean) => {
    // Pin the filter shown first, so clearing it doesn't make the editor jump to another one.
    if (next) {
      const first = filters.find(isFilterBarFilterActive) ?? filters[0];
      setPickedKey((current) => current ?? first?.key ?? null);
    }
    setOpenState(next);
    onOpenChange(next);
  };
  const popup = useAnchoredPopup(open, setOpen);

  const selected =
    filters.find((filter) => filter.key === pickedKey) ??
    filters.find(isFilterBarFilterActive) ??
    filters[0];

  const moveSelection = (event: KeyboardEvent, index: number) => {
    const last = filters.length - 1;
    const next =
      event.key === "ArrowDown"
        ? Math.min(index + 1, last)
        : event.key === "ArrowUp"
          ? Math.max(index - 1, 0)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    const target = next === null ? undefined : filters[next];
    if (!target) return;
    event.preventDefault();
    setPickedKey(target.key);
    tabRefs.current.get(target.key)?.focus();
  };

  return (
    <div className="inline-flex shrink-0">
      <Button
        ref={popup.refs.setReference as Ref<HTMLButtonElement>}
        type="button"
        variant="outline"
        size="sm"
        aria-label="Filter"
        aria-expanded={open}
        className={cn(
          "h-8 gap-1.5 px-2.5 text-xs font-normal",
          activeCount > 0 && "border-primary/40 text-primary",
        )}
        {...popup.getReferenceProps()}
      >
        <Icon icon={UiFilter} className="text-[14px]" />
        <span>Filter</span>
        {activeCount > 0 && (
          <span
            data-filter-menu-count
            className="rounded-full bg-muted px-1.5 text-[10px] font-medium text-muted-foreground"
          >
            {activeCount}
          </span>
        )}
        <Icon
          icon={open ? UiChevronUp : UiChevronDown}
          className="text-muted-foreground"
        />
      </Button>

      {open && selected && (
        <FloatingPortal>
          <FloatingFocusManager context={popup.context} modal={false}>
            <div
              ref={popup.refs.setFloating}
              role="dialog"
              aria-label="Filter menu"
              style={{ ...popup.floatingStyles, zIndex: popup.floatingZ }}
              className="flex max-h-[min(30rem,calc(100vh-2rem))] w-[min(40rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-lg shadow-black/10"
              {...popup.getFloatingProps()}
            >
              <div className="flex min-h-0 flex-1">
              <div
                role="tablist"
                aria-orientation="vertical"
                aria-label="Filters"
                className="flex w-44 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border p-1.5"
              >
                {filters.map((filter, index) => {
                  const isSelected = filter.key === selected.key;
                  return (
                    <button
                      key={filter.key}
                      ref={(node) => {
                        if (node) tabRefs.current.set(filter.key, node);
                        else tabRefs.current.delete(filter.key);
                      }}
                      type="button"
                      role="tab"
                      id={`${baseId}-tab-${filter.key}`}
                      aria-selected={isSelected}
                      aria-controls={`${baseId}-panel`}
                      tabIndex={isSelected ? 0 : -1}
                      title={filter.description ?? filter.label}
                      data-filter-menu-tab={filter.key}
                      className={cn(
                        "flex h-8 w-full items-center gap-2 rounded px-2 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected
                          ? "bg-accent text-accent-foreground"
                          : "hover:bg-accent/60",
                      )}
                      onClick={() => setPickedKey(filter.key)}
                      onKeyDown={(event) => moveSelection(event, index)}
                    >
                      <LabelIcon
                        icon={sizedIcon(filter.icon, 14)}
                        className="text-[14px] text-muted-foreground"
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {filter.label}
                      </span>
                      {isFilterBarFilterActive(filter) && (
                        <span
                          aria-label="Active"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                        />
                      )}
                      {isSelected && (
                        <Icon
                          icon={UiChevronRight}
                          className="shrink-0 text-muted-foreground"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div
                role="tabpanel"
                id={`${baseId}-panel`}
                aria-labelledby={`${baseId}-tab-${selected.key}`}
                className="flex min-w-0 flex-1 flex-col overflow-y-auto p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    {selected.label}
                  </div>
                  <button
                    type="button"
                    aria-label={`Clear ${selected.label}`}
                    className="text-[10px] text-primary disabled:text-muted-foreground"
                    disabled={!isFilterBarFilterActive(selected)}
                    onClick={() => clearFilterBarFilter(selected)}
                  >
                    Clear
                  </button>
                </div>
                {selected.description && (
                  <p className="mb-2 text-xs text-muted-foreground">
                    {selected.description}
                  </p>
                )}
                <div key={selected.key} className="min-w-0">
                  {renderPanel(selected)}
                </div>
              </div>
              </div>

              <div className="flex shrink-0 justify-end gap-2 border-t border-border p-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-3 text-xs"
                  onClick={() => setOpen(false)}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  className="h-8 px-3 text-xs"
                  disabled={isPending}
                  onClick={() => {
                    onApply();
                    setOpen(false);
                  }}
                >
                  {isPending ? "Loading…" : applyLabel}
                </Button>
              </div>
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </div>
  );
}
