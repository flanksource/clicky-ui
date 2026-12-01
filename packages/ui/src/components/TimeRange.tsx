import { useEffect, useRef, useState, type Ref } from "react";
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
import { UiArrowRight, UiCalendar, UiClose, UiWatch } from "../icons";
import { cn } from "../lib/utils";
import { useEscapeLayer, useFloatingZIndex } from "../overlay/modalStack";
import { Button } from "./button";
import { CalendarGrid } from "./calendar-grid";
import { Select } from "./select";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type TimeRangeKind = "time" | "date";

export type TimeRangePresetGroup = "min" | "hr" | "day" | "wk+" | "this" | "last";

export type TimeRangePreset = {
  /** Visible label for the preset row. */
  label: string;
  /** Start value applied when the preset is selected, e.g. `now-1h`. */
  from: string;
  /** End value applied when the preset is selected, usually `now`. */
  to: string;
};

export type TimeRangeChipRow = {
  /** Stable row id used as the React key. */
  id: string;
  /** Group label shown beside the chips. */
  label: string;
  /** Preset chips rendered in this row. */
  chips: {
    /** Compact label shown in the chip. */
    label: string;
    /** Start value applied when clicked, e.g. `now-15m`. */
    token: string;
    /** Optional end value; defaults to `now`. */
    to?: string;
    /** Accessible label for the chip button. */
    ariaLabel?: string;
    /** Optional browser tooltip. */
    title?: string;
  }[];
};

export type TimeRangeProps = {
  /** Controls whether the inputs accept date-only or date-time values. */
  kind?: TimeRangeKind;
  /** Label shown in the trigger before the selected range summary. */
  label?: string;
  /** Current start value. Relative values such as `now-1h` are supported. */
  from?: string;
  /** Current end value. Relative values such as `now` are supported. */
  to?: string;
  /** Called when the user applies a typed value or preset. */
  onApply: (from: string, to: string) => void;
  /** Presets or preset groups to show in the popup. */
  presets?: Array<TimeRangePreset | TimeRangePresetGroup>;
  /** Explicit chip rows; overrides the built-in preset group layout. */
  chipRows?: TimeRangeChipRow[];
  /**
   * Collects only the start, for an API that takes a single "since" instant. The end input is not
   * rendered and every applied range ends at `now` (an unset start applies `("", "")`). Chips and
   * presets whose end is not `now` (this week, last month, a closed preset) cannot be expressed and
   * are not offered; the trigger shows the start alone and ignores `to`. Default false.
   */
  startOnly?: boolean;
  /** Enables time fields for date-time ranges. */
  timeEnabled?: boolean;
  /** Selected timezone shown in the popup. */
  timeZone?: string;
  /** Available timezone options. */
  timeZones?: string[];
  /** Placeholder for the start input. */
  fromPlaceholder?: string;
  /** Placeholder for the end input. */
  toPlaceholder?: string;
  /** Trigger text when neither boundary is set. */
  emptyLabel?: string;
  /** Aligns the popup to the trigger's left or right edge. */
  align?: "left" | "right";
  /** Disables opening and applying changes. */
  disabled?: boolean;
  /** Classes applied to the root wrapper. */
  className?: string;
  /** Classes applied to the trigger button. */
  triggerClassName?: string;
  /** Classes applied to the popup panel. */
  panelClassName?: string;
  /**
   * Icon-only trigger for narrow bars: the current range moves into the
   * accessible name and the tooltip instead of visible text.
   */
  compact?: boolean;
  /**
   * Renders the picker panel in the normal flow instead of behind a trigger button + floating popup,
   * for hosts that are already a panel (e.g. `FilterBar variant="menu"`). The calendar button on each
   * input then expands a month calendar inline below it rather than opening the browser's native
   * date popup. The host owns the title and dismissal, so the header and Cancel are omitted.
   */
  inline?: boolean;
};

const defaultTimeChipRows: TimeRangeChipRow[] = [
  {
    id: "minutes",
    label: "Min",
    chips: [
      { label: "5m", token: "now-5m" },
      { label: "15m", token: "now-15m" },
      { label: "30m", token: "now-30m" },
    ],
  },
  {
    id: "hours",
    label: "Hr",
    chips: [
      { label: "1h", token: "now-1h" },
      { label: "2h", token: "now-2h" },
      { label: "4h", token: "now-4h" },
      { label: "8h", token: "now-8h" },
      { label: "12h", token: "now-12h" },
    ],
  },
  {
    id: "days",
    label: "Day",
    chips: [
      { label: "1d", token: "now-1d" },
      { label: "2d", token: "now-2d" },
      { label: "3d", token: "now-3d" },
      { label: "1w", token: "now-1w" },
    ],
  },
  {
    id: "weeks",
    label: "Wk+",
    chips: [
      { label: "2w", token: "now-2w" },
      { label: "1M", token: "now-1M" },
      { label: "3M", token: "now-3M" },
      { label: "6M", token: "now-6M" },
      { label: "1y", token: "now-1y" },
    ],
  },
];

const timeChipRowsByGroup: Record<
  Exclude<TimeRangePresetGroup, "this" | "last">,
  TimeRangeChipRow
> = {
  min: defaultTimeChipRows[0]!,
  hr: defaultTimeChipRows[1]!,
  day: defaultTimeChipRows[2]!,
  "wk+": defaultTimeChipRows[3]!,
};

const defaultDateChipRows: TimeRangeChipRow[] = [
  {
    id: "days",
    label: "Day",
    chips: [
      { label: "1d", token: "now-1d" },
      { label: "2d", token: "now-2d" },
      { label: "3d", token: "now-3d" },
      { label: "7d", token: "now-7d" },
    ],
  },
  {
    id: "weeks",
    label: "Wk",
    chips: [
      { label: "1w", token: "now-1w" },
      { label: "2w", token: "now-2w" },
      { label: "4w", token: "now-4w" },
    ],
  },
  {
    id: "months",
    label: "Mo",
    chips: [
      { label: "1M", token: "now-1M" },
      { label: "3M", token: "now-3M" },
      { label: "6M", token: "now-6M" },
      { label: "1y", token: "now-1y" },
    ],
  },
];

const thisLastChipRows: Record<Extract<TimeRangePresetGroup, "this" | "last">, TimeRangeChipRow> = {
  this: {
    id: "this",
    label: "This",
    chips: [
      { label: "Week", token: "now/w", to: "now/w+1w", ariaLabel: "this week" },
      {
        label: "Month",
        token: "now/M",
        to: "now/M+1M",
        ariaLabel: "this month",
      },
      {
        label: "Quarter",
        token: "now/q",
        to: "now/q+1q",
        ariaLabel: "this quarter",
      },
      { label: "Year", token: "now/y", to: "now/y+1y", ariaLabel: "this year" },
    ],
  },
  last: {
    id: "last",
    label: "Last",
    chips: [
      { label: "Week", token: "now/w-1w", to: "now/w", ariaLabel: "last week" },
      {
        label: "Month",
        token: "now/M-1M",
        to: "now/M",
        ariaLabel: "last month",
      },
      {
        label: "Quarter",
        token: "now/q-1q",
        to: "now/q",
        ariaLabel: "last quarter",
      },
      { label: "Year", token: "now/y-1y", to: "now/y", ariaLabel: "last year" },
    ],
  },
};

export function TimeRange({
  kind = "time",
  label = "Time range",
  from = "",
  to = "",
  onApply,
  presets,
  chipRows,
  startOnly = false,
  timeEnabled = false,
  timeZone,
  timeZones,
  fromPlaceholder,
  toPlaceholder,
  emptyLabel,
  align = "right",
  disabled = false,
  className,
  triggerClassName,
  panelClassName,
  compact = false,
  inline = false,
}: TimeRangeProps) {
  const [open, setOpen] = useState(false);
  const isOpen = inline || open;
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);
  // Zones only matter once time fields are on; a control without them never reads `timeZone`.
  const checkZone = (zone: string, source: string) => (timeEnabled ? assertTimeZone(zone, source) : zone);
  const resolvedDefaultTimeZone = checkZone(timeZone ?? getDefaultTimeZone(), "the timeZone prop");
  const [selectedTimeZone, setSelectedTimeZone] = useState(resolvedDefaultTimeZone);

  const activeTimeZones = resolveTimeZones(timeZones, selectedTimeZone);
  activeTimeZones.forEach((zone) => checkZone(zone, "an entry of timeZones"));
  const { rows: activeChipRows, presets: activePresets } = resolvePresetConfig(
    kind,
    presets,
    chipRows,
    startOnly,
  );

  // The popup is portaled (floating-ui) so it escapes the `overflow` clipping of
  // scroll-container ancestors (e.g. AppLayout's `<main overflow-y-auto>`) — the
  // same approach Combobox/DropdownMenu use. `flip`/`shift` keep it on-screen.
  const floatingZ = useFloatingZIndex();
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: align === "left" ? "bottom-start" : "bottom-end",
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useClick(context),
    useDismiss(context, { escapeKey: false }),
    useRole(context, { role: "dialog" }),
  ]);
  useEscapeLayer(open, () => {
    setOpen(false);
    if (refs.domReference.current instanceof HTMLElement) refs.domReference.current.focus();
  });

  useEffect(() => {
    if (isOpen) {
      setDraftFrom(from);
      setDraftTo(to);
      setSelectedTimeZone(resolvedDefaultTimeZone);
    }
  }, [from, isOpen, resolvedDefaultTimeZone, to]);

  // A start-only control has no end to show: a set start always runs to now.
  const shownTo = startOnly ? (from.trim() ? "now" : "") : to;
  const buttonLabel =
    formatSelectedPresetLabel(from, shownTo, activeChipRows, activePresets) ??
    formatRangeLabel(kind, from, shownTo, emptyLabel, timeEnabled ? resolvedDefaultTimeZone : undefined);
  const activeToken = normalizeRangeValue(kind, from, {
    timeEnabled,
    timeZone: selectedTimeZone,
  });

  function applyRange(nextFrom: string, nextTo: string) {
    const normalizedFrom = normalizeRangeValue(kind, nextFrom, {
      timeEnabled,
      timeZone: selectedTimeZone,
      // Only the start of a start-only control can mean "this day's midnight": it always runs to now.
      // A range's bare dates stay bare, so a same-day range keeps its day and a `to` keeps its day end.
      bareDateIsZoneMidnight: startOnly,
    });
    const normalizedTo = startOnly
      ? normalizedFrom
        ? "now"
        : ""
      : normalizeRangeValue(kind, nextTo, {
          timeEnabled,
          timeZone: selectedTimeZone,
        });
    onApply(normalizedFrom, normalizedTo);
    setOpen(false);
  }

  function clearRange() {
    setDraftFrom("");
    setDraftTo("");
    onApply("", "");
    setOpen(false);
  }

  const panel = (
    <>
          {!inline && (
            <div className="flex items-center justify-between border-b border-border/60 px-3.5 py-2.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {label}
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {timeEnabled ? selectedTimeZone : "Relative"}
              </span>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {activeChipRows.length > 0 && (
              <ChipRowList rows={activeChipRows} activeToken={activeToken} onApply={applyRange} />
            )}
            {activePresets.length > 0 && (
              <div className={activeChipRows.length > 0 ? "px-3.5 pb-3" : "px-3.5 pt-3"}>
                <PresetList presets={activePresets} onApply={applyRange} />
              </div>
            )}

            <div className="border-t border-border/60 bg-muted/30 px-3.5 py-2.5">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Custom
                </div>
                {timeEnabled && (
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      TZ
                    </span>
                    <Select
                      aria-label={`${label} timezone`}
                      value={selectedTimeZone}
                      options={activeTimeZones.map((zone) => ({
                        value: zone,
                        label: zone,
                      }))}
                      onChange={(event) => setSelectedTimeZone(checkZone(event.target.value, "the selected time zone"))}
                      className="h-7 w-40 truncate px-2 pr-7 font-mono text-xs"
                    />
                  </div>
                )}
              </div>
              <div className={cn("grid gap-1.5", !startOnly && !inline && "md:grid-cols-[1fr_auto_1fr] md:items-center")}>
                <DraftRangeInput
                  aria-label={`${label} from`}
                  placeholder={
                    fromPlaceholder ?? (kind === "date" ? "YYYY-MM-DD or now-1d" : "now-24h")
                  }
                  value={draftFrom}
                  onChange={setDraftFrom}
                  onClear={() => setDraftFrom("")}
                  pickerKind={kind}
                  inlineCalendar={inline}
                  timeEnabled={timeEnabled}
                  timeZone={selectedTimeZone}
                />
                {!startOnly && (
                  <>
                    {!inline && (
                      <Icon
                        icon={UiArrowRight}
                        className="hidden text-muted-foreground text-[12px] md:block"
                      />
                    )}
                    <DraftRangeInput
                      aria-label={`${label} to`}
                      placeholder={toPlaceholder ?? (kind === "date" ? "YYYY-MM-DD or now" : "now")}
                      value={draftTo}
                      onChange={setDraftTo}
                      onClear={() => setDraftTo("")}
                      pickerKind={kind}
                      inlineCalendar={inline}
                      timeEnabled={timeEnabled}
                      timeZone={selectedTimeZone}
                    />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className={cn("flex items-center border-t border-border/60 px-3 py-2", inline ? "justify-end" : "justify-between")}>
            {!inline && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2.5 text-xs"
                disabled={startOnly ? !from : !from && !to}
                onClick={clearRange}
              >
                Clear
              </Button>
            )}
            <div className="flex gap-1.5">
              {!inline && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </Button>
              )}
              <Button
                type="button"
                variant="default"
                size="sm"
                className="h-7 px-3.5 text-xs"
                onClick={() => applyRange(draftFrom, draftTo)}
              >
                Apply
              </Button>
            </div>
          </div>
    </>
  );

  if (inline) {
    return (
      <div role="group" aria-label={label} className={cn("flex min-w-0 flex-col", className)}>
        {panel}
      </div>
    );
  }

  return (
    <div className={cn("inline-flex", className)}>
      <Button
        ref={refs.setReference as Ref<HTMLButtonElement>}
        type="button"
        variant="outline"
        size="sm"
        aria-label={compact ? `${label} filter: ${buttonLabel}` : `${label} filter`}
        title={compact ? buttonLabel : undefined}
        disabled={disabled}
        className={cn(
          "h-7 min-w-0 text-xs font-normal",
          compact ? "w-8 justify-center px-0 max-md:h-8" : "w-fit max-w-[12rem] gap-2 px-2",
          triggerClassName,
        )}
        {...getReferenceProps()}
      >
        <Icon
          icon={kind === "time" ? UiWatch : UiCalendar}
          className="text-muted-foreground text-[14px]"
        />
        {!compact && <span className="truncate font-normal tabular-nums">{buttonLabel}</span>}
      </Button>

      {open && (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false}>
            <div
              ref={refs.setFloating}
              role="dialog"
              aria-label={label}
              style={{ ...floatingStyles, zIndex: floatingZ }}
              className={cn(
                "flex max-h-[min(32rem,calc(100vh-2rem))] w-[22.5rem] max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg shadow-black/10 outline-none",
                panelClassName,
              )}
              {...getFloatingProps()}
            >
              {panel}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </div>
  );
}

function DraftRangeInput({
  value,
  onChange,
  onClear,
  placeholder,
  pickerKind,
  inlineCalendar,
  timeEnabled,
  timeZone,
  ...rest
}: {
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
  placeholder: string | undefined;
  pickerKind?: TimeRangeKind;
  /** Expands a month calendar below the input instead of opening the native date popup. */
  inlineCalendar: boolean;
  timeEnabled: boolean;
  /** Zone the date and time fields are shown and edited in. */
  timeZone: string;
  "aria-label": string;
}) {
  const ariaLabel = rest["aria-label"];
  const showCalendar = pickerKind !== undefined;
  const showTimeInput = pickerKind === "time" && timeEnabled;
  const { date: datePart, time: timePart } = splitDateTime(value, showTimeInput ? timeZone : undefined);
  const [calendarOpen, setCalendarOpen] = useState(false);

  function setDatePart(nextDate: string) {
    if (!showTimeInput) {
      onChange(nextDate);
      return;
    }
    if (!nextDate) {
      onChange(timePart ? `T${timePart}` : "");
      return;
    }
    onChange(timePart ? `${nextDate}T${timePart}` : nextDate);
  }

  function setTimePart(nextTime: string) {
    if (!nextTime) {
      onChange(datePart);
      return;
    }
    onChange(datePart ? `${datePart}T${nextTime}` : `T${nextTime}`);
  }

  return (
    <div className="space-y-1">
      <DraftTextInput
        ariaLabel={ariaLabel}
        placeholder={placeholder}
        value={showTimeInput ? datePart : value}
        onChange={showTimeInput ? setDatePart : onChange}
        onClear={onClear}
        showCalendar={showCalendar}
        {...(inlineCalendar
          ? { inlineCalendar: { expanded: calendarOpen, onToggle: () => setCalendarOpen((open) => !open) } }
          : {})}
      />
      {inlineCalendar && showCalendar && calendarOpen && (
        <div className="rounded-md border border-border bg-background p-2">
          <CalendarGrid
            value={ISO_DATE.test(datePart.trim()) ? datePart.trim() : ""}
            onSelect={setDatePart}
          />
        </div>
      )}
      {showTimeInput && (
        <DraftTimeInput ariaLabel={`${ariaLabel} time`} value={timePart} onChange={setTimePart} />
      )}
    </div>
  );
}

function resolvePresetConfig(
  kind: TimeRangeKind,
  presets: TimeRangeProps["presets"],
  chipRows: TimeRangeChipRow[] | undefined,
  startOnly = false,
) {
  const resolved = resolveAllPresets(kind, presets, chipRows);
  if (!startOnly) return resolved;
  // A start-only control always ends at now, so a chip or preset with another end cannot be offered.
  return {
    rows: resolved.rows
      .map((row) => ({ ...row, chips: row.chips.filter((chip) => (chip.to ?? "now") === "now") }))
      .filter((row) => row.chips.length > 0),
    presets: resolved.presets.filter((preset) => preset.to === "now"),
  };
}

function resolveAllPresets(
  kind: TimeRangeKind,
  presets: TimeRangeProps["presets"],
  chipRows: TimeRangeChipRow[] | undefined,
) {
  if (presets === undefined) {
    return {
      rows: chipRows ?? (kind === "date" ? defaultDateChipRows : defaultTimeChipRows),
      presets: [] as TimeRangePreset[],
    };
  }

  const rows: TimeRangeChipRow[] = chipRows ? [...chipRows] : [];
  const presetList: TimeRangePreset[] = [];

  for (const preset of presets) {
    if (typeof preset !== "string") {
      presetList.push(preset);
      continue;
    }
    if (preset === "this" || preset === "last") {
      rows.push(thisLastChipRows[preset]);
      continue;
    }
    rows.push(timeChipRowsByGroup[preset]);
  }

  return { rows, presets: presetList };
}

function DraftTextInput({
  ariaLabel,
  value,
  onChange,
  onClear,
  placeholder,
  showCalendar,
  inlineCalendar,
}: {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
  placeholder: string | undefined;
  showCalendar: boolean;
  /** When set, the calendar button toggles a host-rendered inline calendar instead of the native popup. */
  inlineCalendar?: { expanded: boolean; onToggle: () => void };
}) {
  const pickerRef = useRef<HTMLInputElement | null>(null);
  const hasValue = value.length > 0;
  const paddingRight = showCalendar ? (hasValue ? "pr-12" : "pr-7") : "pr-7";

  return (
    <div className="relative">
      <input
        type="text"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
          paddingRight,
        )}
      />
      {hasValue && (
        <button
          type="button"
          aria-label={`Clear ${ariaLabel}`}
          onClick={onClear}
          className={cn(
            "absolute inset-y-0 inline-flex w-5 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            showCalendar ? "right-6" : "right-1",
          )}
        >
          <Icon icon={UiClose} className="text-[12px]" />
        </button>
      )}
      {showCalendar && (
        <>
          {!inlineCalendar && (
            <input
              ref={pickerRef}
              type="date"
              tabIndex={-1}
              aria-hidden="true"
              value={ISO_DATE.test(value.trim()) ? value.trim() : ""}
              onChange={(event) => onChange(event.target.value)}
              className="pointer-events-none absolute left-0 top-0 h-0 w-0 opacity-0"
            />
          )}
          <button
            type="button"
            aria-label={`Pick ${ariaLabel}`}
            {...(inlineCalendar ? { "aria-expanded": inlineCalendar.expanded } : {})}
            onClick={() => (inlineCalendar ? inlineCalendar.onToggle() : pickerRef.current?.showPicker?.())}
            className="absolute inset-y-0 right-1 inline-flex w-5 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Icon icon={UiCalendar} className="text-[12px]" />
          </button>
        </>
      )}
    </div>
  );
}

function DraftTimeInput({
  ariaLabel,
  value,
  onChange,
}: {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="time"
      aria-label={ariaLabel}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}

/**
 * Splits a draft into the date and time fields. An absolute instant (`Z` or a numeric offset) is
 * shown as wall time in `timeZone`, so the fields mean the same thing as the zone selector beside
 * them; the draft keeps the instant itself until a field is edited. Anything else is wall time
 * already (or date math) and splits as typed.
 */
function splitDateTime(value: string, timeZone?: string) {
  const trimmed = value.trim();
  if (timeZone && hasExplicitOffset(trimmed)) {
    const instant = new Date(trimmed);
    if (!Number.isNaN(instant.getTime())) return wallTimeInZone(instant, timeZone);
  }
  const match = /^(\d{4}-\d{2}-\d{2})?T?(\d{2}:\d{2})?/.exec(trimmed);
  if (!match || trimmed.startsWith("now") || /^[+-]/.test(trimmed)) {
    return { date: trimmed, time: "" };
  }
  return { date: match[1] ?? "", time: match[2] ?? "" };
}

function wallTimeInZone(instant: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(instant)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function ChipRowList({
  rows,
  activeToken,
  onApply,
}: {
  rows: TimeRangeChipRow[];
  activeToken: string;
  onApply: (from: string, to: string) => void;
}) {
  if (rows.length === 0) return null;

  return (
    <div className="px-3.5 py-3" role="list" aria-label="Time filters">
      {rows.map((row, index) => (
        <div
          key={row.id}
          className={cn(
            "grid grid-cols-[2rem_1fr] items-center gap-2",
            index === rows.length - 1 ? "" : "mb-1.5",
          )}
          role="listitem"
        >
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground">
            {row.label}
          </span>
          <div className="flex divide-x divide-border overflow-hidden rounded-[5px] border border-border">
            {row.chips.map((chip) => {
              const active = chip.token === activeToken;
              return (
                <button
                  key={chip.token}
                  type="button"
                  title={chip.title ?? chip.ariaLabel ?? chip.token}
                  aria-label={chip.ariaLabel ?? chip.token}
                  aria-pressed={active}
                  onClick={() => onApply(chip.token, chip.to ?? "now")}
                  className={cn(
                    "flex-1 min-w-0 px-0 py-1.5 text-center font-mono text-[11.5px] leading-none transition-colors focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-foreground font-semibold text-background"
                      : "bg-background font-medium text-muted-foreground hover:bg-muted",
                  )}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function PresetList({
  presets,
  onApply,
}: {
  presets: TimeRangePreset[];
  onApply: (from: string, to: string) => void;
}) {
  if (presets.length === 0) return null;

  return (
    <div className="mb-3 space-y-1" role="list" aria-label="Time filters">
      {presets.map((preset) => (
        <button
          key={`${preset.label}-${preset.from}-${preset.to}`}
          type="button"
          className="flex h-8 w-full items-center justify-between gap-3 rounded-md border border-border bg-background px-2 text-left text-xs hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => onApply(preset.from, preset.to)}
        >
          <span className="min-w-0 truncate font-medium">{preset.label}</span>
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
            {formatPresetRange(preset)}
          </span>
        </button>
      ))}
    </div>
  );
}

function formatSelectedPresetLabel(
  from: string,
  to: string,
  rows: TimeRangeChipRow[],
  presets: TimeRangePreset[],
) {
  const normalizedFrom = from.trim();
  const normalizedTo = to.trim();
  if (!normalizedFrom && !normalizedTo) return undefined;

  for (const row of rows) {
    for (const chip of row.chips) {
      if (chip.token === normalizedFrom && (chip.to ?? "now") === normalizedTo) {
        return chip.ariaLabel ?? chip.title ?? chip.label;
      }
    }
  }

  return presets.find((preset) => preset.from === normalizedFrom && preset.to === normalizedTo)
    ?.label;
}

function formatPresetRange({ from, to }: TimeRangePreset) {
  if (!from) return to;
  if (!to || to === "now") return from;
  return `${from} -> ${to}`;
}

function normalizeRangeValue(
  kind: TimeRangeKind,
  value: string,
  options: { timeEnabled?: boolean; timeZone?: string; bareDateIsZoneMidnight?: boolean } = {},
) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed === "now" || trimmed.startsWith("now")) return trimmed;
  if (kind === "time" && /^[+-]\d/.test(trimmed)) return `now${trimmed}`;
  if (kind === "time" && options.timeEnabled) {
    // A bare date stays a bare date, as it always did, unless the caller says it is unambiguous: a
    // start-only control's start, where it means that day's midnight in the selected zone (left bare
    // it would resolve as midnight UTC).
    const bare = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
    if (bare && !options.bareDateIsZoneMidnight) return trimmed;
    const wallTime = bare ? `${trimmed}T00:00` : trimmed;
    return encodeDateTimeWithOffset(wallTime, options.timeZone ?? getDefaultTimeZone());
  }
  return trimmed;
}

/** Fails at the point a zone enters the component, naming it, instead of crashing later inside `Intl`. */
function assertTimeZone(zone: string, source: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
  } catch (error) {
    throw new Error(`TimeRange: ${source} ${JSON.stringify(zone)} is not a valid IANA time zone`, { cause: error });
  }
  return zone;
}

/** An absolute instant as `YYYY-MM-DD HH:mm` wall time in `timeZone`, the shape of the library's "iso" timestamp format. */
function absoluteLabel(value: string, timeZone: string | undefined) {
  if (!timeZone || !hasExplicitOffset(value)) return value;
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return value;
  const { date, time } = wallTimeInZone(instant, timeZone);
  return `${date} ${time}`;
}

function formatRangeLabel(
  kind: TimeRangeKind,
  from: string,
  to: string,
  emptyLabel?: string,
  timeZone?: string,
) {
  const trimmedFrom = from.trim();
  const trimmedTo = to.trim();

  if (!trimmedFrom && !trimmedTo) {
    // An unset range filters nothing, so naming a window here would claim one
    // the query does not apply.
    return emptyLabel ?? (kind === "date" ? "Any date" : "Any time");
  }

  if (kind === "time") {
    const normalizedFrom = absoluteLabel(normalizeRangeValue(kind, trimmedFrom), timeZone);
    const normalizedTo = absoluteLabel(normalizeRangeValue(kind, trimmedTo || "now"), timeZone);
    if (!normalizedFrom) return normalizedTo;
    if (normalizedTo === "now") return normalizedFrom;
    return `${normalizedFrom} -> ${normalizedTo}`;
  }

  if (trimmedFrom && trimmedTo && trimmedFrom === trimmedTo) {
    return trimmedFrom;
  }

  if (!trimmedFrom) return trimmedTo;
  if (!trimmedTo) return trimmedFrom;
  return `${trimmedFrom} -> ${trimmedTo}`;
}

function getDefaultTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function resolveTimeZones(timeZones: string[] | undefined, selectedTimeZone: string) {
  const zones = timeZones && timeZones.length > 0 ? timeZones : [selectedTimeZone, "UTC"];
  return Array.from(new Set([selectedTimeZone, ...zones, "UTC"].filter(Boolean)));
}

function encodeDateTimeWithOffset(value: string, timeZone: string) {
  if (!isLocalDateTime(value) || hasExplicitOffset(value)) return value;

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/);
  if (!match) return value;

  const [, year, month, day, hour, minute, second = "00"] = match;
  const localUtcMillis = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  );
  return `${year}-${month}-${day}T${hour}:${minute}:${second}${formatOffset(wallTimeOffsetMinutes(timeZone, localUtcMillis))}`;
}

const DAY_MS = 86_400_000;

/**
 * The UTC offset a wall time (given as its digits read as UTC) carries in `timeZone`. The offsets a
 * day either side are the only candidates a DST change near the wall time can produce; a candidate
 * is valid when it is the offset in force at the instant it implies. Two rules fix the two cases
 * where that is not exactly one candidate, the same for every zone (the order of the offsets, not
 * the side of UTC, decides):
 * - a wall time that does not exist (spring forward, e.g. 02:30 on 2026-03-08 in New York) takes the
 *   offset from before the gap, so it lands after the gap (03:30 EDT), as `new Date(...)` does;
 * - a wall time that occurs twice (fall back) takes the first occurrence, the larger offset.
 */
function wallTimeOffsetMinutes(timeZone: string, localUtcMillis: number) {
  const candidates = [
    getTimeZoneOffsetMinutes(timeZone, localUtcMillis - DAY_MS),
    getTimeZoneOffsetMinutes(timeZone, localUtcMillis + DAY_MS),
  ];
  const valid = candidates.filter((offset) => getTimeZoneOffsetMinutes(timeZone, localUtcMillis - offset * 60_000) === offset);
  return valid.length === 0 ? Math.min(...candidates) : Math.max(...valid);
}

function isLocalDateTime(value: string) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?$/.test(value.trim());
}

function hasExplicitOffset(value: string) {
  return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value.trim());
}

/** The UTC offset `timeZone` has at the instant `instantMillis`. */
function getTimeZoneOffsetMinutes(timeZone: string, instantMillis: number) {
  // `timeZone` was validated where it entered the component, so an Intl failure here is a real bug.
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    formatter
      .formatToParts(new Date(instantMillis))
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  const zonedUtcMillis = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return (zonedUtcMillis - instantMillis) / 60_000;
}

function formatOffset(offsetMinutes: number) {
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60)
    .toString()
    .padStart(2, "0");
  const minutes = Math.floor(abs % 60)
    .toString()
    .padStart(2, "0");
  return `${sign}${hours}:${minutes}`;
}
