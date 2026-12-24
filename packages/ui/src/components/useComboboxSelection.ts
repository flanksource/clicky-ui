import { useMemo } from "react";
import type { ComboboxProps, ComboboxTriStateMode } from "./combobox-types";

export type ComboboxSelection = ReturnType<typeof useComboboxSelection>;

/** One view over the single, multiple and tristate values, and the ways to change them. */
export function useComboboxSelection(props: ComboboxProps) {
  const multiple = props.multiple === true;
  const tristate = props.multiple === true && props.tristate === true;
  const modes = useMemo<Record<string, ComboboxTriStateMode>>(
    () =>
      props.multiple === true && props.tristate === true ? props.value : {},
    [props.multiple, props.tristate, props.value],
  );
  const values = useMemo<string[]>(() => {
    if (props.multiple === true && props.tristate === true)
      return Object.keys(props.value);
    if (props.multiple === true) return props.value;
    return props.value ? [props.value] : [];
  }, [props.multiple, props.tristate, props.value]);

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

  // A tristate value is removed by returning it to neutral — there is no
  // separate "selected" list to splice, the mode record IS the selection.
  function remove(value: string) {
    if (tristate) setMode(value, "neutral");
    else emit(values.filter((selected) => selected !== value));
  }

  return {
    multiple,
    tristate,
    modes,
    values,
    emit,
    setMode,
    remove,
    isSelected: (value: string) => values.includes(value),
    add: (value: string) => {
      if (tristate) setMode(value, "include");
      else if (!multiple) emit([value]);
      else if (!values.includes(value)) emit([...values, value]);
    },
    toggle: (value: string) => {
      if (tristate) {
        const current = Object.hasOwn(modes, value) ? modes[value] : undefined;
        setMode(value, current === undefined ? "include" : current === "include" ? "exclude" : "neutral");
      } else if (values.includes(value)) remove(value);
      else emit([...values, value]);
    },
    removeLast: () => {
      const last = values[values.length - 1];
      if (!tristate) emit(values.slice(0, -1));
      else if (last) setMode(last, "neutral");
    },
    clear: () => {
      if (values.length === 0) return;
      if (props.onClear) props.onClear();
      else if (tristate) emitModes({});
      else emit([]);
    },
  };
}
