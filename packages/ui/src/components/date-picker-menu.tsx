import { useState, type Ref } from "react";
import {
  autoUpdate,
  flip,
  FloatingFocusManager,
  FloatingPortal,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from "@floating-ui/react";
import { Icon } from "../data/Icon";
import { UiCalendar } from "../icons";
import { cn } from "../lib/utils";
import { useEscapeLayer, useFloatingZIndex } from "../overlay/modalStack";
import { calendarDateBound, formatLocalDate, joinDateTimeValue, resolveCalendarDate, splitDateTimeValue } from "./date-math";
import { CalendarGrid, type CalendarDateBounds } from "./calendar-grid";
import { DateMathStatus } from "./json-schema-form-date-math";

const fieldClassName =
  "h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring";

const sectionLabelClassName = "text-[10px] font-semibold uppercase tracking-wider text-muted-foreground";

function DateMathShortcuts({ presets, value, bounds, onSelect }: {
  presets: readonly string[];
  value: string;
  bounds: CalendarDateBounds;
  onSelect: (preset: string) => void;
}) {
  const now = new Date();

  function isSelectable(preset: string, reference: Date) {
    const day = resolveCalendarDate(preset, reference);
    return day !== undefined && day >= bounds.lower && day <= bounds.upper;
  }

  return (
    <div className="flex flex-col gap-1 bg-muted/30 p-3">
      <span className={sectionLabelClassName}>Shortcuts</span>
      <div role="group" aria-label="Date math presets" className="flex flex-col gap-0.5">
        {presets.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-pressed={value === preset}
            disabled={!isSelectable(preset, now)}
            className={cn(
              "h-6 rounded-md px-2.5 text-left font-mono text-[11.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
              value === preset
                ? "bg-foreground font-semibold text-background"
                : "text-muted-foreground hover:bg-muted",
            )}
            onClick={() => {
              if (isSelectable(preset, new Date())) onSelect(preset);
            }}
          >
            {preset}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The calendar button shared by `DatePicker` and `DateTimePicker`. Clicking it opens a popover with
 * an inline calendar (and optionally a time input). With `presets` (date math) it becomes a
 * two-column popover like the TimeRange one: date-math shortcuts on the right and the resolved ISO
 * instant of the current value underneath.
 */
export function DatePickerMenuButton({
  ariaLabel,
  disabled,
  className,
  value,
  min,
  max,
  presets,
  withTime,
  onSelect,
}: {
  ariaLabel: string;
  disabled: boolean | undefined;
  className: string;
  value: string;
  min?: string | number | undefined;
  max?: string | number | undefined;
  /** Date-math shortcuts; leave undefined for a plain calendar with no shortcuts column. */
  presets?: readonly string[] | undefined;
  /** Also offer a time-of-day input next to the date. */
  withTime: boolean;
  onSelect: (expression: string) => void;
}) {
  const [menuOpen, setOpen] = useState(false);
  if (disabled && menuOpen) setOpen(false);
  const open = menuOpen && !disabled;
  const floatingZ = useFloatingZIndex();
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: "bottom-end",
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useClick(context, { enabled: !disabled }),
    useDismiss(context, { escapeKey: false }),
    useRole(context, { role: "dialog" }),
  ]);
  useEscapeLayer(open, () => {
    setOpen(false);
    if (refs.domReference.current instanceof HTMLElement) refs.domReference.current.focus();
  });
  const { date, time } = splitDateTimeValue(value);
  const bounds = {
    lower: calendarDateBound(min) ?? -Infinity,
    upper: calendarDateBound(max) ?? Infinity,
  };

  function select(value: string) {
    if (!disabled) onSelect(value);
  }

  function setTime(nextTime: string) {
    select(joinDateTimeValue({ date: date || formatLocalDate(new Date()), time: nextTime }));
  }

  return (
    <>
      <button
        ref={refs.setReference as Ref<HTMLButtonElement>}
        type="button"
        aria-label={ariaLabel}
        disabled={disabled}
        className={className}
        {...getReferenceProps()}
      >
        <Icon icon={UiCalendar} className="text-sm" />
      </button>
      {open && (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false}>
            <div
              ref={refs.setFloating}
              style={{ ...floatingStyles, zIndex: floatingZ }}
              aria-label={ariaLabel}
              className={cn(
                "flex max-w-[calc(100vw-1rem)] flex-col rounded-lg border border-border bg-popover text-popover-foreground shadow-lg shadow-black/10 outline-none",
                presets ? "w-[22rem]" : "w-64",
              )}
              {...getFloatingProps()}
            >
              <div className={cn("grid divide-x divide-border/60", presets && "grid-cols-[minmax(0,1fr)_auto]")}>
                <div className="flex flex-col gap-2 p-3">
                  <CalendarGrid
                    value={date}
                    bounds={bounds}
                    onSelect={(next) => {
                      select(joinDateTimeValue({ date: next, time }));
                      if (!withTime) setOpen(false);
                    }}
                  />
                  {withTime && (
                    <label className="flex flex-col gap-1">
                      <span className={sectionLabelClassName}>Time</span>
                      <input
                        type="time"
                        aria-label="Time"
                        value={time}
                        className={fieldClassName}
                        onChange={(event) => setTime(event.target.value)}
                      />
                    </label>
                  )}
                </div>
                {presets && (
                  <DateMathShortcuts
                    presets={presets}
                    value={value}
                    bounds={bounds}
                    onSelect={(preset) => {
                      select(preset);
                      setOpen(false);
                    }}
                  />
                )}
              </div>
              {presets && (
                <div className="border-t border-border/60 px-3 py-2 empty:hidden">
                  <DateMathStatus value={value} />
                </div>
              )}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}
