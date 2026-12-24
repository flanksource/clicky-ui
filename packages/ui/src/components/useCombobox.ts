import { useEffect, useId, useRef, type KeyboardEvent, type RefObject } from "react";
import { comboboxCommands, handleComboboxKeyDown, type ComboboxParts } from "./combobox-commands";
import type { ComboboxProps } from "./combobox-types";
import { useComboboxMenuState } from "./useComboboxMenuState";
import { useComboboxOptions } from "./useComboboxOptions";
import { useComboboxSelection } from "./useComboboxSelection";

export type ComboboxModel = ReturnType<typeof useCombobox>;

// Dismiss when the pointer goes down, OR focus moves, anywhere outside the
// control and its portaled listbox — so clicking elsewhere in a dialog (the
// backdrop never intercepts a document-level listener) or tabbing to another
// field both close the menu. The listbox is portaled out of the root, so a
// click inside it would otherwise read as "outside" and close before select.
function useDismissOutside(active: boolean, inside: RefObject<HTMLElement | null>[], dismiss: () => void) {
  useEffect(() => {
    if (!active) return;
    const onAway = (e: Event) => {
      if (!inside.some((ref) => ref.current?.contains(e.target as Node))) dismiss();
    };
    document.addEventListener("mousedown", onAway);
    document.addEventListener("focusin", onAway);
    return () => {
      document.removeEventListener("mousedown", onAway);
      document.removeEventListener("focusin", onAway);
    };
  });
}

function useMenuNotifications({ onOpen, onSearch }: ComboboxProps, open: boolean, query: string) {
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
}

/** The state and commands of a Combobox, whichever control and menu present them. */
export function useCombobox(props: ComboboxProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();

  const menu = useComboboxMenuState(props);
  const selection = useComboboxSelection(props);
  const choices = useComboboxOptions(props, selection, menu.query);
  if (menu.highlighted >= choices.navOptions.length) menu.setHighlighted(-1);

  const parts: ComboboxParts = {
    props,
    menuSearch: props.multiple !== true && props.searchPlacement === "menu",
    tags: props.multiple === true && props.variant === "tags",
    selection,
    menu,
    choices,
    inputRef,
    triggerRef,
    listRef,
  };
  const commands = comboboxCommands(parts);
  useMenuNotifications(props, menu.open, menu.query);
  useDismissOutside(menu.open && !menu.inline, [rootRef, listRef], commands.commitAndClose);

  const showToggle =
    !parts.tags || props.options.length > 0 || Boolean(props.onSearch) || Boolean(props.loading);
  return {
    ...parts,
    ...commands,
    rootRef,
    listId: `${props.id ?? generatedId}-listbox`,
    ariaLabel: props.ariaLabel ?? (typeof props.label === "string" ? props.label : undefined),
    showToggle,
    menuOpen: menu.open && (showToggle || choices.customEntry !== null),
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => handleComboboxKeyDown(e, parts, commands),
  };
}
