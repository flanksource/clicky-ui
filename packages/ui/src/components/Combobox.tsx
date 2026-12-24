import { useRef, type RefObject } from "react";
import { cn } from "../lib/utils";
import { LabelIcon } from "../data/Icon";
import { useFloatingZIndex } from "../overlay/modalStack";
import { ComboboxControl } from "./ComboboxControl";
import { ComboboxMenuSearch, ComboboxMenuTrigger } from "./ComboboxMenuTrigger";
import { useCombobox, type ComboboxModel } from "./useCombobox";
import {
  useComboboxLabelWidth,
  useComboboxMenuPosition,
} from "./useComboboxLayout";
import { ComboboxMenu } from "./ComboboxMenu";
import type { ComboboxProps, ComboboxSingleProps } from "./combobox-types";

export type {
  ComboboxMultiProps,
  ComboboxOption,
  ComboboxProps,
  ComboboxSingleProps,
  ComboboxTriStateMode,
  ComboboxTriStateProps,
} from "./combobox-types";

type ComboboxPartProps = {
  combobox: ComboboxModel;
  anchorRef: RefObject<HTMLDivElement | null>;
};

export function Combobox(props: ComboboxProps) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const combobox = useCombobox(props);
  return (
    <div ref={combobox.rootRef} className={cn("relative", props.className)}>
      {combobox.menuSearch && props.multiple !== true ? (
        <ComboboxTrigger props={props} combobox={combobox} anchorRef={anchorRef} />
      ) : (
        <ComboboxField combobox={combobox} anchorRef={anchorRef} />
      )}
      <ComboboxPopup combobox={combobox} anchorRef={anchorRef} />
    </div>
  );
}

function selectionPrefix({ props, choices }: ComboboxModel) {
  const icon = choices.selectedOption?.icon;
  return props.prefix ?? (icon != null ? <LabelIcon icon={icon} className="size-4" /> : null);
}

function canClear({ props, selection }: ComboboxModel) {
  return (props.clearable ?? !props.required) && !props.loading && !props.disabled && selection.values.length > 0;
}

function ComboboxTrigger({ props, combobox, anchorRef }: ComboboxPartProps & { props: ComboboxSingleProps }) {
  const { menu, choices } = combobox;
  return (
    <ComboboxMenuTrigger
      tree={choices.tree}
      anchorRef={anchorRef}
      triggerRef={combobox.triggerRef}
      content={
        props.triggerContent ?? (
          <>
            {selectionPrefix(combobox)}
            <span className="min-w-0 truncate">
              {choices.closedLabel || props.placeholder}
            </span>
          </>
        )
      }
      className={props.triggerClassName}
      disabled={props.disabled}
      open={combobox.menuOpen}
      listId={combobox.listId}
      ariaLabel={combobox.ariaLabel}
      title={props.title}
      clearable={props.clearable === true && canClear(combobox)}
      onClear={combobox.clear}
      clearLabel={props.clearLabel ?? "Clear"}
      onToggle={() => (menu.open ? combobox.commitAndClose() : menu.openMenu())}
    />
  );
}

function ComboboxField({ combobox, anchorRef }: ComboboxPartProps) {
  const { props, menu, selection, choices, inputRef, menuOpen, tags } = combobox;
  const labelRef = useRef<HTMLSpanElement>(null);
  const labelWidth = useComboboxLabelWidth(props.label, labelRef);
  return (
    <ComboboxControl
      tree={choices.tree}
      anchorRef={anchorRef}
      ariaLabel={combobox.ariaLabel}
      ariaRequired={props.ariaRequired}
      closedLabel={choices.closedLabel}
      describedBy={props.describedBy}
      disabled={props.disabled}
      displayValue={tags || menu.open ? menu.query : choices.closedLabel}
      effectivePrefix={selectionPrefix(combobox)}
      highlighted={menuOpen ? menu.highlighted : -1}
      id={props.id}
      inputRef={inputRef}
      invalid={props.invalid}
      label={props.label}
      labelRef={labelRef}
      labelWidth={labelWidth}
      listId={combobox.listId}
      loading={props.loading}
      onClear={combobox.clear}
      {...(props.clearLabel ? { clearLabel: props.clearLabel } : {})}
      onInput={menu.type}
      onKeyDown={combobox.onKeyDown}
      onOpen={menu.openMenu}
      onPaste={combobox.onPaste}
      onRemoveTag={combobox.removeTag}
      onToggle={() => {
        if (menu.open) {
          combobox.commitAndClose();
        } else {
          menu.openMenu();
          inputRef.current?.focus();
        }
      }}
      open={menuOpen}
      options={props.options}
      placeholder={props.placeholder}
      inputPlaceholder={props.inputPlaceholder}
      showToggle={combobox.showToggle && !menu.inline}
      showClear={canClear(combobox)}
      size={props.size}
      suffix={props.suffix}
      tagModes={selection.tristate ? selection.modes : undefined}
      onSetTagMode={selection.setMode}
      tagValues={selection.values}
      tags={tags}
    />
  );
}

function ComboboxMenuHeader({ combobox }: { combobox: ComboboxModel }) {
  const { props, menu } = combobox;
  return (
    <>
      {props.menuHeader}
      {combobox.menuSearch ? (
        <ComboboxMenuSearch
          inputRef={combobox.inputRef}
          value={menu.query}
          ariaLabel={combobox.ariaLabel}
          listId={combobox.listId}
          highlighted={menu.highlighted}
          onChange={menu.type}
          onKeyDown={combobox.onKeyDown}
        />
      ) : null}
    </>
  );
}

function ComboboxPopup({ combobox, anchorRef }: ComboboxPartProps) {
  const { props, menu, selection, choices, listRef } = combobox;
  const floatingZ = useFloatingZIndex();
  const menuPos = useComboboxMenuPosition({
    open: menu.open,
    anchorRef,
    listRef,
    ...(props.menuWidth !== undefined ? { menuWidth: props.menuWidth } : {}),
  });
  if (!combobox.menuOpen || (!menu.inline && !menuPos)) return null;
  return (
    <ComboboxMenu
      customEntry={choices.customEntry}
      filtered={choices.filtered}
      floatingZ={floatingZ}
      footer={choices.footer}
      ariaLabel={combobox.ariaLabel}
      header={combobox.menuSearch || props.menuHeader ? <ComboboxMenuHeader combobox={combobox} /> : undefined}
      hasOptions={props.options.length > 0}
      highlighted={menu.highlighted}
      isSelected={selection.isSelected}
      listId={combobox.listId}
      listRef={listRef}
      loading={props.loading}
      menuPos={menu.inline ? null : menuPos}
      modes={selection.modes}
      multiple={selection.multiple}
      onHighlight={menu.setHighlighted}
      onSelect={combobox.selectOption}
      onSetMode={selection.setMode}
      tristate={selection.tristate}
    />
  );
}
