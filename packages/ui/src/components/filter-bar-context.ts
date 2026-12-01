import { createContext } from "react";

export const FILTER_INPUT_DEBOUNCE_MS = 500;

// When `autoSubmit` is false, debounced fields forward their draft value
// immediately (no timer) so the consumer can accumulate state locally and
// fire one request when Apply is clicked. When true (default) fields debounce
// upstream, matching the live-filter behaviour used in trace/log UIs.
// `compact` is true below the `md` breakpoint: range controls drop their text
// label so the bar stays on one row on a phone.
// `hideLabels` drops the in-field label of text/lookup/combobox shells for
// surfaces that already title the field (e.g. the `variant="menu"` panel header).
// `inlineMenus` renders combobox option lists in flow below the input rather than as a
// floating card, for panels that are themselves already a popover.
export const FilterBarContext = createContext<{
  autoSubmit: boolean;
  compact: boolean;
  hideLabels?: boolean;
  inlineMenus?: boolean;
}>({
  autoSubmit: true,
  compact: false,
});
