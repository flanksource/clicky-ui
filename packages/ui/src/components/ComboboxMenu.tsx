import { Fragment, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { FilterPill } from "../data/FilterPill";
import { Icon, LabelIcon } from "../data/Icon";
import { UiCheck } from "../icons";
import { cn } from "../lib/utils";
import type { ComboboxOption, ComboboxTriStateMode } from "./combobox-types";
import type { ComboboxMenuPosition } from "../lib/combobox";

export function ComboboxMenu({
  customEntry,
  filtered,
  floatingZ,
  footer,
  header,
  ariaLabel,
  hasOptions,
  highlighted,
  isSelected,
  listId,
  listRef,
  loading,
  menuPos,
  modes,
  multiple,
  onHighlight,
  onSelect,
  onSetMode,
  tristate,
}: {
  customEntry: ComboboxOption | null;
  filtered: ComboboxOption[];
  floatingZ: number;
  footer: ReactNode;
  header?: ReactNode;
  ariaLabel?: string | undefined;
  /** Whether the control has an option set at all (before filtering). */
  hasOptions: boolean;
  highlighted: number;
  isSelected: (value: string) => boolean;
  listId: string | undefined;
  listRef: RefObject<HTMLDivElement | null>;
  loading: boolean | undefined;
  /** Floating position; omit to render the list inline in the normal flow below the control. */
  menuPos?: ComboboxMenuPosition | null;
  modes: Record<string, ComboboxTriStateMode>;
  multiple: boolean;
  onHighlight: (index: number) => void;
  onSelect: (option: ComboboxOption) => void;
  onSetMode: (value: string, mode: string) => void;
  tristate: boolean;
}) {
  const inline = menuPos == null;
  const mobile = menuPos?.strategy === "mobile";
  const isEmpty =
    filtered.length === 0 && !customEntry && !loading && !hasOptions && footer == null && !header;
  const listbox = (
    <div
      id={header ? undefined : listId}
      ref={listRef}
      role={header ? undefined : "listbox"}
      aria-label={header ? undefined : ariaLabel}
      aria-multiselectable={!header && multiple ? true : undefined}
      {...(menuPos != null
        ? {
            style: {
              position: mobile ? "absolute" : "fixed",
              ...(menuPos.top != null
                ? { top: menuPos.top }
                : { bottom: menuPos.bottom }),
              left: menuPos.left,
              ...(mobile ? { width: menuPos.width } : { minWidth: menuPos.width }),
              maxWidth: menuPos.maxWidth,
              maxHeight: menuPos.maxHeight,
              zIndex: mobile ? undefined : floatingZ,
              pointerEvents: mobile ? "auto" : undefined,
            } as const,
          }
        : {})}
      className={cn(
        "text-popover-foreground",
        // Inline is headless: the host panel owns the chrome, sizing and scrolling.
        inline
          ? "mt-1 w-full"
          : "overflow-auto rounded-md border border-border bg-popover p-1 shadow-lg shadow-black/5",
        !inline && !mobile && "w-max",
      )}
    >
      {header}
      <div
        className={cn(filtered.some(option => option.layout === "responsive") && "@container/combobox-options")}
        id={header ? listId : undefined}
        role={header ? "listbox" : undefined}
        aria-label={header ? ariaLabel : undefined}
        aria-multiselectable={header && multiple ? true : undefined}
      >
        {loading && filtered.length === 0 && (
          <div className="px-2 py-4 text-center text-sm text-muted-foreground">
            Loading…
          </div>
        )}
        {/* "No results" answers "did my query match anything?" — a control with
          no option set at all (a free tag list) was never asked the question, so
          it says nothing rather than reporting an empty search. */}
        {!loading && filtered.length === 0 && !customEntry && hasOptions && (
          <div className="px-2 py-4 text-center text-sm text-muted-foreground">
            No results
          </div>
        )}
        {filtered.map((option, index) => {
          const selected = isSelected(option.value);
          const mode = tristate && Object.hasOwn(modes, option.value) ? modes[option.value] : undefined;
          const showHeader =
            option.group != null && option.group !== filtered[index - 1]?.group;
          const selectionIndicator = (
            <span
              data-slot="combobox-selection-indicator"
              aria-hidden
              className={cn(
                "shrink-0 text-xs",
                option.description && option.descriptionLayout !== "inline" && "mt-1",
                selected ? "opacity-100" : "opacity-0",
              )}
            >
              <Icon icon={UiCheck} />
            </span>
          );
          return (
            <Fragment key={option.value}>
              {showHeader && (
                <div
                  role="presentation"
                  className="select-none px-2 pb-1 pt-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
                >
                  {option.group}
                </div>
              )}
              <div
                id={listId ? `${listId}-${index}` : undefined}
                role="option"
                aria-selected={tristate ? mode != null : selected}
                aria-disabled={option.disabled}
                data-combobox-value={option.value}
                {...(mode != null
                  ? {
                      "aria-label": `${option.label}, ${
                        mode === "include" ? "included" : "excluded"
                      }`,
                    }
                  : {})}
                {...(option.title !== undefined ? { title: option.title } : {})}
                {...(tristate ? { "data-filter-option": option.value } : {})}
                onMouseDown={(event) => {
                  event.preventDefault();
                  if (!tristate && !option.disabled) onSelect(option);
                }}
                {...(tristate
                  ? {
                      onClick: () => {
                        if (!option.disabled) onSelect(option);
                      },
                    }
                  : {})}
                onMouseEnter={() => onHighlight(index)}
                className={cn(
                  "flex cursor-pointer rounded-sm py-1.5 text-sm",
                  multiple ? "gap-2 px-2" : "gap-1.5 px-1.5",
                  option.layout === "responsive" ? "items-start @min-[28rem]/combobox-options:items-center" : option.description && option.descriptionLayout !== "inline" ? "items-start" : "items-center",
                  index === highlighted && "bg-accent",
                  selected && !tristate && "font-medium",
                  option.disabled && "cursor-not-allowed opacity-50",
                  option.className,
                )}
              >
                {tristate ? (
                  <div className="min-w-0 flex-1">
                    <FilterPill
                      mode={mode ?? "neutral"}
                      togglePosition="right"
                      interactive={false}
                      label={
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <LabelIcon
                            icon={option.icon}
                            className="shrink-0 text-sm text-muted-foreground"
                          />
                          <span className="truncate">{option.label}</span>
                        </span>
                      }
                      onModeChange={(next) => onSetMode(option.value, next)}
                      className="w-full justify-between"
                      {...(option.count !== undefined
                        ? { count: option.count }
                        : {})}
                    />
                    <ComboboxOptionDescription
                      description={option.description}
                    />
                  </div>
                ) : (
                  <>
                    {multiple && selectionIndicator}
                    <LabelIcon
                      icon={option.icon}
                      className={cn(
                        "shrink-0 text-sm text-muted-foreground",
                        option.description && option.descriptionLayout !== "inline" && "mt-1",
                      )}
                    />
                    <ComboboxOptionText option={option} />
                    {option.trailing != null && option.layout !== "responsive" && (
                      // Capped and truncating rather than `shrink-0`: in a menu
                      // clamped by the viewport edge the label is what identifies
                      // the option, so the preview yields first.
                      <span className="ml-auto min-w-0 max-w-[55%] truncate pl-2 text-right text-xs text-muted-foreground">
                        {option.trailing}
                      </span>
                    )}
                    {!multiple && selectionIndicator}
                  </>
                )}
              </div>
            </Fragment>
          );
        })}
        {customEntry && (
          <div
            id={listId ? `${listId}-${filtered.length}` : undefined}
            role="option"
            aria-selected={false}
            data-filter-add-custom={customEntry.value}
            title={customEntry.title}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelect(customEntry)}
            onMouseEnter={() => onHighlight(filtered.length)}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-primary",
              highlighted === filtered.length && "bg-accent",
            )}
          >
            <LabelIcon
              icon={customEntry.icon}
              className="text-sm text-muted-foreground"
            />
            <span className="min-w-0 truncate">{customEntry.label}</span>
          </div>
        )}
        {footer != null && (
          <div className="select-none px-2 py-1.5 text-[11px] text-muted-foreground">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
  if (inline) return isEmpty ? null : listbox;
  return createPortal(
    mobile ? (
      <div
        data-slot="combobox-viewport-layer"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: floatingZ,
          pointerEvents: "none",
        }}
      >
        {listbox}
      </div>
    ) : (
      listbox
    ),
    document.body,
  );
}

function ComboboxOptionText({ option }: { option: ComboboxOption }) {
  const responsive = option.layout === "responsive";
  return (
    <span data-slot="combobox-option-text" className={cn("min-w-0 flex-1", responsive ? "flex flex-col gap-1 @min-[28rem]/combobox-options:flex-row @min-[28rem]/combobox-options:items-center @min-[28rem]/combobox-options:gap-2" : option.descriptionLayout === "inline" && "flex items-center gap-2")}>
      <span className={cn("block min-w-0", responsive ? "whitespace-normal [overflow-wrap:anywhere] @min-[28rem]/combobox-options:flex-1 @min-[28rem]/combobox-options:truncate" : "truncate")}>{option.label}</span>
      <ComboboxOptionDescription description={option.description} inline={option.descriptionLayout === "inline"} responsive={responsive} />
      {responsive && option.trailing != null && (
        <span className="min-w-0 text-xs font-normal text-muted-foreground @min-[28rem]/combobox-options:ml-auto @min-[28rem]/combobox-options:max-w-[55%] @min-[28rem]/combobox-options:truncate @min-[28rem]/combobox-options:pl-2 @min-[28rem]/combobox-options:text-right">
          {option.trailing}
        </span>
      )}
    </span>
  );
}

function ComboboxOptionDescription({
  description,
  inline = false,
  responsive = false,
}: {
  description: string | undefined;
  inline?: boolean;
  responsive?: boolean;
}) {
  return description ? (
    <span className={cn("text-xs font-normal leading-4 text-muted-foreground", responsive ? "min-w-0 whitespace-normal [overflow-wrap:anywhere] @min-[28rem]/combobox-options:max-w-[55%] @min-[28rem]/combobox-options:shrink-0 @min-[28rem]/combobox-options:truncate" : inline ? "min-w-0 truncate" : "mt-0.5 block whitespace-pre-line")}>
      {description}
    </span>
  ) : null;
}
