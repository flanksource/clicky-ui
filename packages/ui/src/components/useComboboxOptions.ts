import { useMemo } from "react";
import {
  createComboboxCustomEntry,
  multipleComboboxLabel,
  withSelectedComboboxOptions,
} from "../lib/combobox-values";
import { useComboboxTree } from "./combobox-tree";
import type { ComboboxOption, ComboboxProps } from "./combobox-types";
import type { ComboboxSelection } from "./useComboboxSelection";

export type ComboboxChoices = ReturnType<typeof useComboboxOptions>;

/** The options whose text contains a lower-cased, trimmed query. */
export function matchingOptions(options: ComboboxOption[], text: string) {
  return options.filter(
    (o) =>
      o.label.toLowerCase().includes(text) ||
      o.description?.toLowerCase().includes(text) ||
      o.group?.toLowerCase().includes(text) ||
      o.value.toLowerCase().includes(text),
  );
}

function selectionLabel(
  { tristate, multiple, modes, values }: Pick<ComboboxSelection, "tristate" | "multiple" | "modes" | "values">,
  options: ComboboxOption[],
  selectedOption: ComboboxOption | undefined,
) {
  if (tristate) {
    const all = Object.values(modes);
    const includes = all.filter((mode) => mode === "include").length;
    const excludes = all.length - includes;
    return [includes > 0 && `+${includes}`, excludes > 0 && `-${excludes}`]
      .filter(Boolean)
      .join(" ");
  }
  if (multiple) return multipleComboboxLabel(options, values);
  return selectedOption?.selectedLabel ?? selectedOption?.label ?? values[0] ?? "";
}

/** The rows the menu shows for what is typed, and how the selection reads while it is closed. */
export function useComboboxOptions(
  props: ComboboxProps,
  selection: ComboboxSelection,
  query: string,
) {
  const { options, allowCustomValue = true, onNew, onSearch } = props;
  const { multiple, tristate, modes, values } = selection;
  const single = props.multiple === true ? undefined : props;

  const selectedOption = useMemo(() => {
    const selected = multiple ? undefined : values[0];
    if (!selected) return undefined;
    return (
      options.find((option) => option.value === selected) ??
      (allowCustomValue ? (onNew?.(selected) ?? undefined) : undefined)
    );
  }, [allowCustomValue, multiple, onNew, options, values]);
  const closedLabel = useMemo(
    () => selectionLabel({ tristate, multiple, modes, values }, options, selectedOption),
    [tristate, multiple, modes, values, options, selectedOption],
  );

  const trimmedQuery = query.trim();
  const browsing = !multiple && !trimmedQuery && !onSearch;
  const browse = browsing ? single?.browse : undefined;
  const matches = useMemo(() => {
    if (onSearch) return withSelectedComboboxOptions(options, values);
    if (!trimmedQuery) return browse?.options ?? options;
    return matchingOptions(options, trimmedQuery.toLowerCase());
  }, [browse, onSearch, options, trimmedQuery, values]);
  const filtered = useComboboxTree(matches, selectedOption, browsing);

  const hidesCustomEntry = single?.searchPlacement === "menu" && filtered.length > 0;
  const customEntry = useMemo<ComboboxOption | null>(
    () =>
      hidesCustomEntry
        ? null
        : createComboboxCustomEntry({
            allowCustomValue,
            query: trimmedQuery,
            multiple,
            tristate,
            onNew,
            choices: options,
            selectedValues: values,
          }),
    [allowCustomValue, hidesCustomEntry, multiple, onNew, options, values, trimmedQuery, tristate],
  );
  const navOptions = useMemo(
    () => (customEntry ? [...filtered, customEntry] : filtered),
    [filtered, customEntry],
  );

  return {
    selectedOption,
    closedLabel,
    footer: browse ? browse.footer : props.footer,
    filtered,
    tree: filtered[0]?.level !== undefined,
    customEntry,
    navOptions,
  };
}
