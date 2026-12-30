import type { ClipboardEvent, KeyboardEvent, RefObject } from "react";
import { splitOnComboboxSeparators } from "../lib/combobox-values";
import { moveInTree, type MenuOption } from "./combobox-tree";
import type { ComboboxOption, ComboboxProps } from "./combobox-types";
import type { ComboboxMenuState } from "./useComboboxMenuState";
import { matchingOptions, type ComboboxChoices } from "./useComboboxOptions";
import type { ComboboxSelection } from "./useComboboxSelection";

export type ComboboxParts = {
  props: ComboboxProps;
  menuSearch: boolean;
  tags: boolean;
  selection: ComboboxSelection;
  menu: ComboboxMenuState;
  choices: ComboboxChoices;
  inputRef: RefObject<HTMLInputElement | null>;
  triggerRef: RefObject<HTMLButtonElement | null>;
  listRef: RefObject<HTMLDivElement | null>;
};

export type ComboboxCommands = ReturnType<typeof comboboxCommands>;

/** What the control, the menu and the keyboard can do to the combobox. */
export function comboboxCommands(parts: ComboboxParts) {
  const { props, menuSearch, tags, selection, menu, choices, inputRef, triggerRef } = parts;
  const { options, onNew, onCreate, allowCustomValue = true } = props;
  const separators =
    tags && allowCustomValue && props.multiple === true && props.tristate !== true
      ? (props.separators ?? [])
      : [];

  function create(option: ComboboxOption): string | null {
    return onCreate ? onCreate(option) : option.value;
  }

  // Adds several values at once (a separator key commits one, a paste commits
  // many). Batched deliberately: adding one per token would each read the same
  // stale selection, so only the last would survive.
  function addValues(raw: string[]) {
    const known = new Set(options.map((option) => option.value));
    const seen = new Set(selection.values);
    const added: string[] = [];
    for (const entry of raw) {
      const trimmed = entry.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      const created = known.has(trimmed)
        ? trimmed
        : create(onNew?.(trimmed) ?? { value: trimmed, label: trimmed });
      if (created === null || seen.has(created)) continue;
      seen.add(created);
      added.push(created);
    }
    if (added.length > 0) selection.emit([...selection.values, ...added]);
    menu.setQuery("");
  }

  function typedValue(text: string): string | null {
    if (options.some((option) => option.value === text)) return text;
    const candidate = onNew ? onNew(text) : { value: text, label: text };
    return candidate && create(candidate);
  }

  function commitTyped() {
    const text = menu.query.trim();
    if (choices.customEntry) {
      const created = create(choices.customEntry);
      if (created !== null) selection.add(created);
    } else if (!selection.multiple && allowCustomValue && text && text !== selection.values[0]) {
      const created = typedValue(text);
      if (created !== null) selection.emit([created]);
    }
  }

  function selectCustomEntry(entry: ComboboxOption) {
    const created = create(entry);
    if (created !== null) selection.add(created);
    if (selection.multiple) menu.setQuery("");
    else menu.close();
  }

  function selectOption(option: MenuOption) {
    if (option.folder) {
      menu.setHighlighted(choices.filtered.indexOf(option));
      option.folder.toggle();
      return;
    }
    if (option === choices.customEntry) {
      selectCustomEntry(option);
    } else if (selection.multiple) {
      selection.toggle(option.value);
      if (!selection.tristate) menu.setHighlighted(-1);
    } else {
      selection.emit([option.value]);
      menu.close();
    }
    (menuSearch ? triggerRef : inputRef).current?.focus();
  }

  return {
    separators,
    addValues,
    selectOption,
    // Dismissing a menu search discards what was typed in it.
    commitAndClose: () => {
      if (!menuSearch) commitTyped();
      menu.close();
    },
    // A pasted list arrives as one string; without this it would land as a single
    // nonsense tag reading "80, 443".
    onPaste: (e: ClipboardEvent<HTMLInputElement>) => {
      if (separators.length === 0) return;
      const pasted = splitOnComboboxSeparators(e.clipboardData.getData("text"), separators);
      if (pasted.length < 2) return;
      e.preventDefault();
      addValues(pasted);
    },
    clear: () => {
      selection.clear();
      inputRef.current?.focus();
      menu.close();
    },
    removeTag: (value: string) => {
      selection.remove(value);
      inputRef.current?.focus();
    },
  };
}

function handleTagKey(e: KeyboardEvent<HTMLInputElement>, { tags, menu, selection }: ComboboxParts, commands: ComboboxCommands) {
  if (commands.separators.includes(e.key)) {
    commands.addValues([menu.query]);
  } else if (tags && e.key === "Backspace" && menu.query === "" && selection.values.length > 0) {
    selection.removeLast();
  } else {
    return false;
  }
  e.preventDefault();
  return true;
}

function handleArrow(e: KeyboardEvent<HTMLInputElement>, { menu, choices, listRef }: ComboboxParts) {
  const { open, highlighted } = menu;
  const last = choices.navOptions.length - 1;
  const inTree = open && choices.tree && highlighted >= 0;
  let next: number;
  if (e.key === "ArrowDown") next = highlighted < last ? highlighted + 1 : 0;
  else if (e.key === "ArrowUp") next = highlighted > 0 ? highlighted - 1 : last;
  else if (inTree && (e.key === "ArrowLeft" || e.key === "ArrowRight")) next = moveInTree(choices.filtered, highlighted, e.key);
  else return false;

  e.preventDefault();
  if (open) {
    menu.setHighlighted(next);
    listRef.current
      ?.querySelectorAll<HTMLElement>('[role="option"], [role="treeitem"]')
      [next]?.scrollIntoView?.({ block: "nearest" });
  } else if (e.key === "ArrowDown") menu.openMenu();
  return true;
}

// With no custom values to commit, Enter takes the first match instead of
// discarding the query. Matched against the query itself, so a stale or pinned
// row from `onSearch` is never picked.
function firstMatch({ props, selection, menu }: ComboboxParts) {
  const text = menu.query.trim().toLowerCase();
  if (selection.multiple || (props.allowCustomValue ?? true) || !text) return undefined;
  return matchingOptions(props.options, text).find((option) => !option.disabled);
}

function handleEnter(e: KeyboardEvent<HTMLInputElement>, parts: ComboboxParts, commands: ComboboxCommands) {
  const { props, menuSearch, selection, menu, choices } = parts;
  if (menuSearch) e.preventDefault();
  const highlighted = choices.navOptions[menu.highlighted];
  const custom = selection.multiple || menuSearch ? choices.customEntry : null;
  const chosen = highlighted && !highlighted.disabled ? highlighted : (custom ?? firstMatch(parts));
  if (menu.open && chosen) {
    e.preventDefault();
    commands.selectOption(chosen);
    return;
  }
  commands.commitAndClose();
  props.onKeyDown?.(e);
}

function handleEscape(e: KeyboardEvent<HTMLInputElement>, { menuSearch, menu, triggerRef }: ComboboxParts) {
  if (!menu.open || menu.inline) return;
  e.preventDefault();
  if (menuSearch) e.stopPropagation();
  menu.close();
  if (menuSearch) triggerRef.current?.focus();
}

export function handleComboboxKeyDown(e: KeyboardEvent<HTMLInputElement>, parts: ComboboxParts, commands: ComboboxCommands) {
  if (handleTagKey(e, parts, commands) || handleArrow(e, parts)) return;
  if (e.key === "Enter") handleEnter(e, parts, commands);
  else if (e.key === "Escape") handleEscape(e, parts);
  else parts.props.onKeyDown?.(e);
}
