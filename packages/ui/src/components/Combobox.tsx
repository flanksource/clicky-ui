import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import { cn } from "../lib/utils";
import { LabelIcon } from "../data/Icon";
import { useFloatingZIndex } from "../overlay/modalStack";
import { ComboboxControl } from "./ComboboxControl";
import { ComboboxMenuSearch, ComboboxMenuTrigger } from "./ComboboxMenuTrigger";
import {
  useComboboxLabelWidth,
  useComboboxMenuPosition,
} from "./useComboboxLayout";
import { ComboboxMenu } from "./ComboboxMenu";
import { moveInTree, useComboboxTree, type MenuOption } from "./combobox-tree";
import type {
  ComboboxOption,
  ComboboxProps,
  ComboboxTriStateMode,
} from "./combobox-types";
import {
  createComboboxCustomEntry,
  multipleComboboxLabel,
  splitOnComboboxSeparators,
  withSelectedComboboxOptions,
} from "../lib/combobox-values";

export type {
  ComboboxMultiProps,
  ComboboxOption,
  ComboboxProps,
  ComboboxSingleProps,
  ComboboxTriStateMode,
  ComboboxTriStateProps,
} from "./combobox-types";

export function Combobox(props: ComboboxProps) {
  const {
    options,
    placeholder,
    inputPlaceholder,
    label,
    ariaLabel: ariaLabelProp,
    disabled,
    required,
    invalid,
    ariaRequired,
    describedBy,
    allowCustomValue = true,
    onNew,
    onCreate,
    id,
    size,
    className,
    loading,
    onSearch,
    onOpen,
    onKeyDown: onKeyDownProp,
    suffix,
    prefix,
    footer,
    menuHeader,
  } = props;
  const multiple = props.multiple === true;
  const menuSearch = !multiple && props.searchPlacement === "menu";
  const generatedId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tristate = props.multiple === true && props.tristate === true;
  const tags = props.multiple === true && props.variant === "tags";
  const separators =
    props.multiple === true && props.tristate !== true
      ? (props.separators ?? [])
      : [];
  const modes = useMemo<Record<string, ComboboxTriStateMode>>(
    () =>
      props.multiple === true && props.tristate === true ? props.value : {},
    [props.multiple, props.tristate, props.value],
  );
  const selectedValues = useMemo<string[]>(() => {
    if (props.multiple === true && props.tristate === true)
      return Object.keys(props.value);
    if (props.multiple === true) return props.value;
    return props.value ? [props.value] : [];
  }, [props.multiple, props.tristate, props.value]);

  const rootRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  // An inline list is the host panel's content, not a popup: it is always showing,
  // so there is nothing to open, dismiss or toggle.
  const inlineMenu = props.menuPlacement === "inline";
  const [popupOpen, setOpen] = useState(false);
  const open = inlineMenu || popupOpen;
  const floatingZ = useFloatingZIndex();
  const menuPos = useComboboxMenuPosition({
    open,
    anchorRef,
    listRef,
    ...(props.menuWidth !== undefined ? { menuWidth: props.menuWidth } : {}),
  });
  const [query, setQuery] = useState("");
  const previousValue = useRef(props.value);
  useEffect(() => {
    if (props.onInputValueChange && props.multiple !== true && previousValue.current !== props.value && open) setQuery(props.value);
    previousValue.current = props.value;
  }, [props.value, props.multiple, props.onInputValueChange, open]);
  const [highlighted, setHighlighted] = useState(-1);
  const labelWidth = useComboboxLabelWidth(label, labelRef);

  const isSelected = (optValue: string) => selectedValues.includes(optValue);
  const selectedOption = useMemo(() => {
    if (multiple) return undefined;
    const selected = selectedValues[0];
    if (!selected) return undefined;
    return (
      options.find((option) => option.value === selected) ??
      (allowCustomValue ? (onNew?.(selected) ?? undefined) : undefined)
    );
  }, [allowCustomValue, multiple, onNew, options, selectedValues]);

  const closedLabel = useMemo(() => {
    if (tristate) {
      const values = Object.values(modes);
      const includes = values.filter((mode) => mode === "include").length;
      const excludes = values.length - includes;
      return [includes > 0 && `+${includes}`, excludes > 0 && `-${excludes}`]
        .filter(Boolean)
        .join(" ");
    }
    if (multiple) {
      return multipleComboboxLabel(options, selectedValues);
    }
    const single = selectedValues[0] ?? "";
    return selectedOption?.selectedLabel ?? selectedOption?.label ?? single;
  }, [tristate, modes, multiple, options, selectedOption, selectedValues]);

  const effectivePrefix =
    prefix ??
    (selectedOption?.icon != null ? (
      <LabelIcon icon={selectedOption.icon} className="size-4" />
    ) : null);

  const displayValue = tags ? query : open ? query : closedLabel;

  const browsing = !multiple && !query.trim() && !onSearch;
  const browse = browsing ? props.browse : undefined;
  const matches = useMemo(() => {
    if (onSearch) return withSelectedComboboxOptions(options, selectedValues);
    const q = query.toLowerCase().trim();
    if (!q) return browse?.options ?? options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.description?.toLowerCase().includes(q) ||
        o.group?.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q),
    );
  }, [browse, onSearch, options, query, selectedValues]);
  const filtered = useComboboxTree(matches, selectedOption, browsing);
  const tree = filtered[0]?.level !== undefined;

  // Read through a ref, so a host that passes a new function on every render is
  // still told once per opening.
  const latestOnOpen = useRef(onOpen);
  useEffect(() => {
    latestOnOpen.current = onOpen;
  }, [onOpen]);
  useEffect(() => {
    if (open) latestOnOpen.current?.();
  }, [open]);

  useEffect(() => {
    if (!onSearch || !open) return;
    const handle = setTimeout(() => onSearch(query.trim()), 250);
    return () => clearTimeout(handle);
  }, [onSearch, open, query]);

  const trimmedQuery = query.trim();
  const customEntry = useMemo<ComboboxOption | null>(
    () =>
      menuSearch && filtered.length > 0
        ? null
        : createComboboxCustomEntry({
            allowCustomValue,
            query: trimmedQuery,
            multiple,
            tristate,
            onNew,
            choices: options,
            selectedValues,
          }),
    [
      allowCustomValue,
      menuSearch,
      filtered.length,
      multiple,
      onNew,
      options,
      selectedValues,
      trimmedQuery,
      tristate,
    ],
  );
  const navOptions = useMemo(
    () => (customEntry ? [...filtered, customEntry] : filtered),
    [filtered, customEntry],
  );

  useEffect(() => {
    setHighlighted(-1);
  }, [query]);
  useEffect(() => {
    if (highlighted >= navOptions.length) setHighlighted(-1);
  }, [highlighted, navOptions.length]);

  useEffect(() => {
    if (!open || inlineMenu) return;
    // Dismiss when the pointer goes down, OR focus moves, anywhere outside the
    // control and its portaled listbox — so clicking elsewhere in a dialog (the
    // backdrop never intercepts a document-level listener) or tabbing to another
    // field both close the menu. The listbox is portaled out of rootRef, so a
    // click inside it would otherwise read as "outside" and close before select.
    const onAway = (e: Event) => {
      const target = e.target as Node;
      if (
        !rootRef.current?.contains(target) &&
        !listRef.current?.contains(target)
      ) {
        commitAndClose();
      }
    };
    document.addEventListener("mousedown", onAway);
    document.addEventListener("focusin", onAway);
    return () => {
      document.removeEventListener("mousedown", onAway);
      document.removeEventListener("focusin", onAway);
    };
  });

  function emit(next: string[]) {
    if (props.multiple === true && props.tristate !== true) {
      props.onChange(next);
    } else if (props.multiple !== true) {
      props.onChange(next[0] ?? "");
    }
  }

  function emitModes(next: Record<string, ComboboxTriStateMode>) {
    if (props.multiple === true && props.tristate === true)
      props.onChange(next);
  }

  function setMode(value: string, mode: string) {
    if (mode === "include" || mode === "exclude") {
      emitModes({ ...modes, [value]: mode });
      return;
    }
    const next = { ...modes };
    delete next[value];
    emitModes(next);
  }

  function cycleOption(value: string) {
    const current = Object.hasOwn(modes, value) ? modes[value] : undefined;
    setMode(
      value,
      current === undefined
        ? "include"
        : current === "include"
          ? "exclude"
          : "neutral",
    );
  }

  function openMenu() {
    if (open) return;
    setQuery("");
    setHighlighted(-1);
    setOpen(true);
  }
  function createOptionValue(option: ComboboxOption): string | null {
    return onCreate ? onCreate(option) : option.value;
  }
  function emitCustomValue(value: string) {
    if (tristate) {
      setMode(value, "include");
      return;
    }
    if (multiple) {
      if (!selectedValues.includes(value)) emit([...selectedValues, value]);
      return;
    }
    emit([value]);
  }

  // Adds several values at once (a separator key commits one, a paste commits
  // many). Batched deliberately: emitCustomValue per token would each read the
  // same stale selectedValues, so only the last would survive.
  function addValues(raw: string[]) {
    const next = [...selectedValues];
    for (const entry of raw) {
      const trimmed = entry.trim();
      if (!trimmed || next.includes(trimmed)) continue;
      const existing = options.find((option) => option.value === trimmed);
      const candidate = existing ??
        onNew?.(trimmed) ?? { value: trimmed, label: trimmed };
      const created = existing ? existing.value : createOptionValue(candidate);
      if (created !== null && !next.includes(created)) next.push(created);
    }
    if (next.length !== selectedValues.length) emit(next);
    setQuery("");
    setHighlighted(-1);
  }

  // A pasted list arrives as one string; without this it would land as a single
  // nonsense tag reading "80, 443".
  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    if (!tags || !allowCustomValue || separators.length === 0) return;
    const text = e.clipboardData.getData("text");
    const parts = splitOnComboboxSeparators(text, separators);
    if (parts.length < 2) return;
    e.preventDefault();
    addValues(parts);
  }

  function commitAndClose() {
    if (menuSearch) {
      setQuery("");
      setOpen(false);
      setHighlighted(-1);
      return;
    }
    const trimmed = query.trim();
    if (customEntry) {
      const created = createOptionValue(customEntry);
      if (created !== null) emitCustomValue(created);
    } else if (
      !multiple &&
      allowCustomValue &&
      trimmed &&
      trimmed !== selectedValues[0]
    ) {
      const existing = options.find((option) => option.value === trimmed);
      const candidate =
        existing ??
        (onNew
          ? onNew(trimmed)
          : {
              value: trimmed,
              label: trimmed,
            });
      const created = candidate
        ? existing
          ? existing.value
          : createOptionValue(candidate)
        : null;
      if (created !== null) emit([created]);
    }
    setQuery("");
    setOpen(false);
    setHighlighted(-1);
  }

  function selectOption(opt: MenuOption) {
    if (opt.folder) {
      setHighlighted(filtered.indexOf(opt));
      opt.folder.toggle();
      return;
    }
    if (opt === customEntry) {
      const created = createOptionValue(opt);
      if (created !== null) emitCustomValue(created);
      setQuery("");
      setHighlighted(-1);
      if (!multiple) {
        setOpen(false);
      }
      (menuSearch ? triggerRef : inputRef).current?.focus();
      return;
    }
    if (tristate) {
      cycleOption(opt.value);
      inputRef.current?.focus();
      return;
    }
    if (multiple) {
      const next = isSelected(opt.value)
        ? selectedValues.filter((v) => v !== opt.value)
        : [...selectedValues, opt.value];
      emit(next);
      setHighlighted(-1);
      inputRef.current?.focus();
      return;
    }
    emit([opt.value]);
    setQuery("");
    setOpen(false);
    setHighlighted(-1);
    (menuSearch ? triggerRef : inputRef).current?.focus();
  }

  function clear() {
    if (selectedValues.length > 0) {
      if (props.onClear) props.onClear();
      else if (tristate) emitModes({});
      else emit([]);
    }
    setQuery("");
    setHighlighted(-1);
    inputRef.current?.focus();
    setOpen(false);
  }

  // A tristate pill is removed by returning its value to neutral — there is no
  // separate "selected" list to splice, the mode record IS the selection.
  function removeTag(value: string) {
    if (tristate) setMode(value, "neutral");
    else emit(selectedValues.filter((selected) => selected !== value));
    inputRef.current?.focus();
  }

  function scrollToHighlighted(index: number) {
    const list = listRef.current;
    if (!list) return;
    const item = list.querySelectorAll<HTMLElement>('[role="option"], [role="treeitem"]')[index];
    item?.scrollIntoView?.({ block: "nearest" });
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (tags && allowCustomValue && separators.includes(e.key)) {
      e.preventDefault();
      addValues([query]);
      return;
    }
    if (
      tags &&
      e.key === "Backspace" &&
      query === "" &&
      selectedValues.length > 0
    ) {
      e.preventDefault();
      const last = selectedValues[selectedValues.length - 1];
      if (tristate) {
        if (last) setMode(last, "neutral");
      } else {
        emit(selectedValues.slice(0, -1));
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      const next = highlighted < navOptions.length - 1 ? highlighted + 1 : 0;
      setHighlighted(next);
      scrollToHighlighted(next);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return;
      const next = highlighted > 0 ? highlighted - 1 : navOptions.length - 1;
      setHighlighted(next);
      scrollToHighlighted(next);
    } else if (open && tree && highlighted >= 0 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      const next = moveInTree(filtered, highlighted, e.key);
      setHighlighted(next);
      scrollToHighlighted(next);
    } else if (e.key === "Enter") {
      if (menuSearch) e.preventDefault();
      if (
        open &&
        highlighted >= 0 &&
        navOptions[highlighted] &&
        !navOptions[highlighted].disabled
      ) {
        e.preventDefault();
        selectOption(navOptions[highlighted]);
        return;
      }
      if (open && (multiple || menuSearch) && customEntry) {
        e.preventDefault();
        selectOption(customEntry);
        return;
      }
      commitAndClose();
      onKeyDownProp?.(e);
    } else if (e.key === "Escape") {
      if (open && !inlineMenu) {
        e.preventDefault();
        if (menuSearch) e.stopPropagation();
        setQuery("");
        setOpen(false);
        setHighlighted(-1);
        if (menuSearch) triggerRef.current?.focus();
      }
    } else {
      onKeyDownProp?.(e);
    }
  }

  const listId = `${id ?? generatedId}-listbox`;
  const ariaLabel =
    ariaLabelProp ?? (typeof label === "string" ? label : undefined);
  const showClear =
    (props.clearable ?? !required) && !loading && !disabled && selectedValues.length > 0;
  const showToggle = !tags || options.length > 0 || Boolean(onSearch) || Boolean(loading);
  const menuOpen = open && (showToggle || customEntry !== null);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      {menuSearch ? (
        <ComboboxMenuTrigger
          tree={tree}
          anchorRef={anchorRef}
          triggerRef={triggerRef}
          content={
            props.triggerContent ?? (
              <>
                {effectivePrefix}
                <span className="min-w-0 truncate">
                  {closedLabel || placeholder}
                </span>
              </>
            )
          }
          className={props.triggerClassName}
          disabled={disabled}
          open={menuOpen}
          listId={listId}
          ariaLabel={ariaLabel}
          title={props.title}
          clearable={props.clearable === true && showClear}
          onClear={clear}
          clearLabel={props.clearLabel ?? "Clear"}
          onToggle={() => (open ? commitAndClose() : openMenu())}
        />
      ) : (
        <ComboboxControl
          tree={tree}
          anchorRef={anchorRef}
          ariaLabel={ariaLabel}
          ariaRequired={ariaRequired}
          closedLabel={closedLabel}
          describedBy={describedBy}
          disabled={disabled}
          displayValue={displayValue}
          effectivePrefix={effectivePrefix}
          highlighted={menuOpen ? highlighted : -1}
          id={id}
          inputRef={inputRef}
          invalid={invalid}
          label={label}
          labelRef={labelRef}
          labelWidth={labelWidth}
          listId={listId}
          loading={loading}
          onClear={clear}
          {...(props.clearLabel ? { clearLabel: props.clearLabel } : {})}
          onInput={(value) => {
            setQuery(value);
            props.onInputValueChange?.(value);
            if (!open) setOpen(true);
          }}
          onKeyDown={onKeyDown}
          onOpen={openMenu}
          onPaste={onPaste}
          onRemoveTag={removeTag}
          onToggle={() => {
            if (open) {
              commitAndClose();
            } else {
              openMenu();
              inputRef.current?.focus();
            }
          }}
          open={menuOpen}
          options={options}
          placeholder={placeholder}
          inputPlaceholder={inputPlaceholder}
          showToggle={showToggle && !inlineMenu}
          showClear={showClear}
          size={size}
          suffix={suffix}
          tagModes={tristate ? modes : undefined}
          onSetTagMode={setMode}
          tagValues={selectedValues}
          tags={tags}
        />
      )}
      {menuOpen && (inlineMenu || (menuPos && typeof document !== "undefined")) && (
        <ComboboxMenu
          customEntry={customEntry}
          filtered={filtered}
          floatingZ={floatingZ}
          footer={browse ? browse.footer : footer}
          ariaLabel={ariaLabel}
          header={
            menuSearch || menuHeader ? (
              <>
                {menuHeader}
                {menuSearch ? (
                  <ComboboxMenuSearch
                    inputRef={inputRef}
                    value={query}
                    ariaLabel={ariaLabel}
                    listId={listId}
                    highlighted={highlighted}
                    onChange={value => { setQuery(value); props.onInputValueChange?.(value); }}
                    onKeyDown={onKeyDown}
                  />
                ) : null}
              </>
            ) : undefined
          }
          hasOptions={options.length > 0}
          highlighted={highlighted}
          isSelected={isSelected}
          listId={listId}
          listRef={listRef}
          loading={loading}
          menuPos={inlineMenu ? null : menuPos}
          modes={modes}
          multiple={multiple}
          onHighlight={setHighlighted}
          onSelect={selectOption}
          onSetMode={setMode}
          tristate={tristate}
        />
      )}
    </div>
  );
}
