import { useState } from "react";
import type { ComboboxProps } from "./combobox-types";

export type ComboboxMenuState = ReturnType<typeof useComboboxMenuState>;

/** Whether the menu is open, what is typed in it and which row is highlighted. */
export function useComboboxMenuState(props: ComboboxProps) {
  // An inline list is the host panel's content, not a popup: it is always showing,
  // so there is nothing to open, dismiss or toggle.
  const inline = props.menuPlacement === "inline";
  const [popupOpen, setPopupOpen] = useState(false);
  const [query, setQueryText] = useState("");
  const [highlighted, setHighlighted] = useState(-1);
  const open = inline || popupOpen;

  function setQuery(next: string) {
    setQueryText(next);
    setHighlighted(-1);
  }

  const value = props.multiple === true ? undefined : props.value;
  const [syncedValue, setSyncedValue] = useState(value);
  if (syncedValue !== value) {
    setSyncedValue(value);
    if (props.onInputValueChange && open && value !== undefined && value !== query) setQuery(value);
  }

  return {
    inline,
    open,
    query,
    highlighted,
    setQuery,
    setHighlighted,
    openMenu: () => {
      if (open) return;
      setQuery("");
      setPopupOpen(true);
    },
    close: () => {
      setQuery("");
      setPopupOpen(false);
    },
    type: (text: string) => {
      setQuery(text);
      props.onInputValueChange?.(text);
      if (!open) setPopupOpen(true);
    },
  };
}
