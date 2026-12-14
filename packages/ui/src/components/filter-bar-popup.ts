import {
  autoUpdate,
  flip,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
  type Placement,
  type UseFloatingReturn,
  type UseInteractionsReturn,
} from "@floating-ui/react";
import { useEscapeLayer, useFloatingZIndex } from "../overlay/modalStack";

type AnchoredPopup = Pick<
  UseFloatingReturn,
  "refs" | "floatingStyles" | "context"
> &
  Pick<UseInteractionsReturn, "getReferenceProps" | "getFloatingProps"> & {
    floatingZ: number;
  };

// Anchored popup wired through floating-ui's portal so it escapes `overflow`
// clipping from scroll-container ancestors (e.g. AppLayout's `<main>`), matching
// Combobox/DropdownMenu. `flip`/`shift` keep it on-screen at viewport edges.
export function useAnchoredPopup(
  open: boolean,
  onOpenChange: (open: boolean) => void,
  placement: Placement = "bottom-start",
): AnchoredPopup {
  const floatingZ = useFloatingZIndex();
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange,
    placement,
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useClick(context),
    useDismiss(context, { escapeKey: false }),
    useRole(context, { role: "dialog" }),
  ]);
  useEscapeLayer(open, () => {
    onOpenChange(false);
    if (refs.domReference.current instanceof HTMLElement)
      refs.domReference.current.focus();
  });
  return {
    refs,
    floatingStyles,
    context,
    floatingZ,
    getReferenceProps,
    getFloatingProps,
  };
}
