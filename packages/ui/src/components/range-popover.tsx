import type { ReactNode, Ref } from "react";
import { Icon, type StaticIconComponent } from "../data/Icon";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { AnchoredFilterDialog } from "./filter-bar-dialog";
import { useAnchoredPopup } from "./filter-bar-popup";

export type RangePopoverProps = {
  label: string;
  icon: StaticIconComponent;
  /** The value as text: the trigger's accessible name and tooltip when `compact`. */
  summary: string;
  /** What the trigger shows beside its icon; defaults to `summary`. */
  trigger?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  align: "left" | "right";
  disabled: boolean;
  compact: boolean;
  className?: string | undefined;
  triggerClassName?: string | undefined;
  panelClassName?: string | undefined;
  children: ReactNode;
};

/** The button a range picker sits behind, and the panel it opens. */
export function RangePopover({
  label,
  icon,
  summary,
  trigger = summary,
  open,
  onOpenChange,
  align,
  disabled,
  compact,
  className,
  triggerClassName,
  panelClassName,
  children,
}: RangePopoverProps) {
  const popup = useAnchoredPopup(open, onOpenChange, align === "left" ? "bottom-start" : "bottom-end");
  return (
    <div className={cn("inline-flex", className)}>
      <Button
        ref={popup.refs.setReference as Ref<HTMLButtonElement>}
        type="button"
        variant="outline"
        size="sm"
        aria-label={compact ? `${label} filter: ${summary}` : `${label} filter`}
        title={compact ? summary : undefined}
        disabled={disabled}
        className={cn(
          "h-7 min-w-0 text-xs font-normal",
          compact ? "w-8 justify-center px-0 max-md:h-8" : "w-fit max-w-[12rem] gap-2 px-2",
          triggerClassName,
        )}
        {...popup.getReferenceProps()}
      >
        <Icon icon={icon} className="text-muted-foreground text-[14px]" />
        {!compact && <span className="truncate font-normal tabular-nums">{trigger}</span>}
      </Button>
      {open && (
        <AnchoredFilterDialog
          popup={popup}
          label={label}
          className={cn(
            "flex max-h-[min(32rem,calc(100vh-2rem))] w-[22.5rem] max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-lg border border-border bg-popover p-0 text-popover-foreground shadow-lg shadow-black/10 outline-none",
            panelClassName,
          )}
        >
          {children}
        </AnchoredFilterDialog>
      )}
    </div>
  );
}

export function RangePanelHeader({ label, hint }: { label: string; hint: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border/60 px-3.5 py-2.5">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className="font-mono text-[10px] text-muted-foreground">{hint}</span>
    </div>
  );
}

/** Clear and Cancel are left out by omitting their handlers, as an inline panel does. */
export function RangePanelFooter({
  clearDisabled,
  onClear,
  onCancel,
  onApply,
}: {
  clearDisabled?: boolean;
  onClear?: () => void;
  onCancel?: () => void;
  onApply: () => void;
}) {
  return (
    <div className={cn("flex items-center border-t border-border/60 px-3 py-2", onClear ? "justify-between" : "justify-end")}>
      {onClear && (
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2.5 text-xs" disabled={clearDisabled} onClick={onClear}>
          Clear
        </Button>
      )}
      <div className="flex gap-1.5">
        {onCancel && (
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2.5 text-xs" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="button" variant="default" size="sm" className="h-7 px-3.5 text-xs" onClick={onApply}>
          Apply
        </Button>
      </div>
    </div>
  );
}
