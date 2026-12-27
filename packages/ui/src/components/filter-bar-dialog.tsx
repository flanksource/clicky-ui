import type { ReactNode } from "react";
import { FloatingFocusManager, FloatingPortal } from "@floating-ui/react";
import { cn } from "../lib/utils";
import type { useAnchoredPopup } from "./filter-bar-popup";

/** The floating dialog of a filter opened with `useAnchoredPopup`. */
export function AnchoredFilterDialog({
  popup,
  label,
  className,
  children,
}: {
  popup: ReturnType<typeof useAnchoredPopup>;
  label: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <FloatingPortal>
      <FloatingFocusManager context={popup.context} modal={false}>
        <dialog
          open
          ref={popup.refs.setFloating}
          aria-label={label}
          style={{ ...popup.floatingStyles, zIndex: popup.floatingZ }}
          className={cn("inset-auto m-0", className)}
          {...popup.getFloatingProps()}
        >
          {children}
        </dialog>
      </FloatingFocusManager>
    </FloatingPortal>
  );
}
