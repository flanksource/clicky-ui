import { Fragment, type KeyboardEventHandler, type RefObject } from "react";
import { cn } from "../lib/utils";
import { Icon } from "../data/Icon";
import type { CommandGroup, CommandItem } from "./CommandPalette.model";

export type CommandPaletteListProps = {
  groups: CommandGroup[];
  /** Flattened rows, in render order — index space for `activeIndex`. */
  items: CommandItem[];
  activeIndex: number;
  listId: string;
  optionId: (item: CommandItem) => string;
  onActivate: (item: CommandItem) => void;
  onHover: (index: number) => void;
  onKeyDown: KeyboardEventHandler<HTMLDivElement>;
  activeItemId?: string | undefined;
  listRef: RefObject<HTMLDivElement | null>;
  loading?: boolean | undefined;
  emptyState?: React.ReactNode;
  listMaxHeight: string | number;
};

function hasSecondary(item: CommandItem): boolean {
  return Boolean(item.description || item.trailing || item.shortcut);
}

/**
 * The palette's grouped listbox. Headings are `role="presentation"` so the
 * option index space stays contiguous — the same trick Combobox uses to scroll
 * by `[role="option"]` index.
 */
export function CommandPaletteList({
  groups,
  items,
  activeIndex,
  listId,
  optionId,
  onActivate,
  onHover,
  onKeyDown,
  activeItemId,
  listRef,
  loading,
  emptyState,
  listMaxHeight,
}: CommandPaletteListProps) {
  // A flat cursor walked alongside the nested render so each row knows its index
  // in the flattened list without a lookup.
  let flatIndex = -1;

  return (
    <div
      ref={listRef}
      id={listId}
      role="listbox"
      aria-label="Commands"
      aria-activedescendant={activeItemId}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="overflow-y-auto overscroll-contain py-density-1"
      style={{ maxHeight: listMaxHeight }}
    >
      {loading ? (
        <div className="px-density-3 py-density-3 text-sm text-muted-foreground">Searching…</div>
      ) : items.length === 0 ? (
        <div className="px-density-3 py-density-4 text-center text-sm text-muted-foreground">
          {emptyState ?? "No results"}
        </div>
      ) : (
        groups.map((group) => {
          const headingId = `${listId}-group-${group.id}`;
          return (
            <Fragment key={group.id}>
              <div role="group" aria-labelledby={group.heading ? headingId : undefined}>
                {group.heading && (
                  <div
                    id={headingId}
                    role="presentation"
                    className="px-density-3 pb-1 pt-density-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground"
                  >
                    {group.heading}
                  </div>
                )}
                {group.items.map((item) => {
                  flatIndex += 1;
                  const index = flatIndex;
                  const active = index === activeIndex;
                  return (
                    <div
                      key={item.id}
                      id={optionId(item)}
                      role="option"
                      aria-selected={active}
                      aria-disabled={item.disabled || undefined}
                      // onMouseMove, not onMouseEnter: keyboard navigation
                      // scrolls rows under a stationary cursor, and mouseenter
                      // would yank the highlight back to wherever it sits.
                      onMouseMove={() => {
                        if (!item.disabled) onHover(index);
                      }}
                      onClick={() => {
                        if (!item.disabled) onActivate(item);
                      }}
                      className={cn(
                        "mx-density-1 flex cursor-pointer flex-wrap items-center gap-x-density-2 gap-y-0.5 rounded-md px-density-2 py-1.5 text-sm",
                        active && "bg-accent text-accent-foreground",
                        item.disabled && "cursor-not-allowed opacity-50",
                      )}
                    >
                      {/* The label grows up to the full row and then truncates;
                          the secondaries sit beside it when both fit, else wrap
                          onto one second line of their own, truncating there. */}
                      <span
                        data-slot="primary"
                        className="flex min-w-0 max-w-full flex-[1_1_auto] items-center gap-density-2"
                      >
                        {item.icon !== undefined && (
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center text-muted-foreground">
                            <Icon
                              {...(typeof item.icon === "string"
                                ? { name: item.icon }
                                : { icon: item.icon })}
                            />
                          </span>
                        )}
                        <span className="min-w-0 truncate" title={item.label}>
                          {item.label}
                        </span>
                      </span>
                      {hasSecondary(item) && (
                        <span
                          data-slot="secondary"
                          className="ml-auto flex min-w-0 max-w-full items-center gap-density-2"
                        >
                          {item.description && (
                            <span
                              className="min-w-0 truncate text-xs text-muted-foreground"
                              title={item.description}
                            >
                              {item.description}
                            </span>
                          )}
                          {item.trailing}
                          {item.shortcut && (
                            <kbd className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                              {item.shortcut}
                            </kbd>
                          )}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </Fragment>
          );
        })
      )}
    </div>
  );
}
