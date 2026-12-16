import { Fragment, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { FilterPill } from "../data/FilterPill";
import { Icon, LabelIcon } from "../data/Icon";
import { UiCheck, UiChevronRight, UiFolder } from "../icons";
import type { MenuOption } from "./combobox-tree";
import { cn } from "../lib/utils";
import type { ComboboxOption, ComboboxTriStateMode } from "./combobox-types";
import type { ComboboxMenuPosition } from "../lib/combobox";

type ComboboxMenuProps = {
  customEntry: ComboboxOption | null;
  filtered: MenuOption[];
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
};

export function ComboboxMenu(props: ComboboxMenuProps) {
  const { filtered, floatingZ, footer, header, ariaLabel, listId, listRef, menuPos, multiple } = props;
  const inline = menuPos == null;
  const mobile = menuPos?.strategy === "mobile";
  if (inline && isEmptyInlineMenu(props)) {
    return null;
  }
  const listboxProps = {
    id: listId,
    role: filtered[0]?.level ? "tree" : "listbox",
    "aria-label": ariaLabel,
    "aria-multiselectable": multiple || undefined,
  };
  const listbox = (
    <div
      ref={listRef}
      {...(!header && listboxProps)}
      style={comboboxMenuStyle(menuPos, floatingZ)}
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
        {...(header ? listboxProps : {})}
      >
        <ComboboxMenuOptions {...props} />
        {footer != null && (
          <div className="select-none px-2 py-1.5 text-[11px] text-muted-foreground">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
  if (inline) return listbox;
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

function isEmptyInlineMenu({
  filtered, customEntry, loading, hasOptions, footer, header,
}: Pick<ComboboxMenuProps, "filtered" | "customEntry" | "loading" | "hasOptions" | "footer" | "header">) {
  return filtered.length === 0 && !customEntry && !loading && !hasOptions && footer == null && !header;
}

function ComboboxMenuOptions({
  filtered, loading, hasOptions, customEntry, listId, isSelected, tristate, modes, multiple, highlighted, onHighlight, onSelect, onSetMode,
}: Pick<
  ComboboxMenuProps,
  "filtered" | "loading" | "hasOptions" | "customEntry" | "listId" | "isSelected" | "tristate"
  | "modes" | "multiple" | "highlighted" | "onHighlight" | "onSelect" | "onSetMode"
>) {
  return (
    <>
      <ComboboxMenuStatus
        hasMatches={filtered.length > 0}
        loading={loading}
        showNoResults={hasOptions && !customEntry}
      />
      {filtered.map((option, index) => (
        <Fragment key={option.folder ? `folder:${option.value}` : `option:${option.value}`}>
          {option.group != null && option.group !== filtered[index - 1]?.group && (
            <div
              role="presentation"
              className="select-none px-2 pb-1 pt-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
            >
              {option.group}
            </div>
          )}
          <ComboboxOptionRow
            id={listId ? `${listId}-${index}` : undefined}
            option={option}
            selected={isSelected(option.value)}
            mode={tristate && Object.hasOwn(modes, option.value) ? modes[option.value] : undefined}
            multiple={multiple}
            tristate={tristate}
            highlighted={index === highlighted}
            onHighlight={() => onHighlight(index)}
            onSelect={onSelect}
            onSetMode={onSetMode}
          />
        </Fragment>
      ))}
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
    </>
  );
}

function ComboboxMenuStatus({
  hasMatches, loading, showNoResults,
}: {
  hasMatches: boolean;
  loading: boolean | undefined;
  showNoResults: boolean;
}) {
  if (hasMatches || (!loading && !showNoResults)) return null;
  return (
    <div className="px-2 py-4 text-center text-sm text-muted-foreground">
      {loading ? "Loading…" : "No results"}
    </div>
  );
}

function comboboxMenuStyle(
  menuPos: ComboboxMenuPosition | null | undefined,
  floatingZ: number,
): CSSProperties | undefined {
  if (menuPos == null) return;
  const mobile = menuPos.strategy === "mobile";
  return {
    position: mobile ? "absolute" : "fixed",
    top: menuPos.top ?? undefined,
    bottom: menuPos.top == null ? menuPos.bottom : undefined,
    left: menuPos.left,
    width: mobile ? menuPos.width : undefined,
    minWidth: mobile ? undefined : menuPos.width,
    maxWidth: menuPos.maxWidth,
    maxHeight: menuPos.maxHeight,
    zIndex: mobile ? undefined : floatingZ,
    pointerEvents: mobile ? "auto" : undefined,
  };
}

function ComboboxOptionRow({
  option, id, selected, mode, multiple, tristate, highlighted, onHighlight, onSelect, onSetMode,
}: Pick<ComboboxMenuProps, "multiple" | "tristate" | "onSelect" | "onSetMode"> & {
  option: MenuOption;
  id: string | undefined;
  selected: boolean;
  mode: ComboboxTriStateMode | undefined;
  highlighted: boolean;
  onHighlight: () => void;
}) {
  return (
    <div
      id={id}
      role={option.level ? "treeitem" : "option"}
      aria-level={option.level}
      aria-expanded={option.folder?.expanded}
      aria-selected={option.folder ? undefined : tristate ? mode != null : selected}
      style={option.level ? { paddingInlineStart: `${0.375 + (option.level - 1) * 1.25}rem` } : undefined}
      aria-disabled={option.disabled}
      data-combobox-value={option.value}
      aria-label={mode && `${option.label}, ${mode === "include" ? "included" : "excluded"}`}
      title={option.title}
      data-filter-option={tristate ? option.value : undefined}
      onMouseDown={(event) => {
        event.preventDefault();
        if (!tristate && !option.disabled) onSelect(option);
      }}
      onClick={tristate && !option.disabled ? () => onSelect(option) : undefined}
      onMouseEnter={onHighlight}
      className={comboboxOptionClasses({ option, multiple, selected: selected && !tristate, highlighted })}
    >
      {option.folder ? (
        <>
          <UiChevronRight aria-hidden className={cn("size-3.5 shrink-0", option.folder.expanded && "rotate-90")} />
          <UiFolder aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate font-medium">{option.label}</span>
        </>
      ) : tristate ? (
        <ComboboxTriStateOption option={option} mode={mode} onSetMode={onSetMode} />
      ) : (
        <ComboboxOptionLabel option={option} multiple={multiple} selected={selected} />
      )}
    </div>
  );
}

function comboboxOptionClasses({
  option, multiple, selected, highlighted,
}: {
  option: ComboboxOption;
  multiple: boolean;
  selected: boolean;
  highlighted: boolean;
}) {
  const stacked = option.description && option.descriptionLayout !== "inline";
  const alignment = option.layout === "responsive"
    ? "items-start @min-[28rem]/combobox-options:items-center"
    : stacked ? "items-start" : "items-center";
  return cn(
    "flex cursor-pointer rounded-sm py-1.5 text-sm",
    multiple ? "gap-2 px-2" : "gap-1.5 px-1.5",
    alignment,
    selected && "font-medium",
    option.disabled && "cursor-not-allowed opacity-50",
    option.className,
    highlighted && "bg-accent",
  );
}

function ComboboxTriStateOption({
  option, mode, onSetMode,
}: {
  option: ComboboxOption;
  mode: ComboboxTriStateMode | undefined;
  onSetMode: ComboboxMenuProps["onSetMode"];
}) {
  return (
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
  );
}

function ComboboxOptionLabel({
  option, multiple, selected,
}: {
  option: ComboboxOption;
  multiple: boolean;
  selected: boolean;
}) {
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
