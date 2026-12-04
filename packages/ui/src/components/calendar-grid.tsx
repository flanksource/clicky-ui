import { useState } from "react";
import { Icon } from "../data/Icon";
import { UiArrowLeft, UiArrowRight } from "../icons";
import { cn } from "../lib/utils";
import { calendarDateBound, calendarMonth, formatCalendarDate, formatLocalDate, monthGrid, shiftMonth } from "./date-math";

const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const navButtonClassName =
  "inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export type CalendarDateBounds = { lower: number; upper: number };

const unbounded: CalendarDateBounds = { lower: -Infinity, upper: Infinity };

/**
 * An inline month calendar. `value` is the selected `YYYY-MM-DD` ("" for none); the month shown
 * follows it until the user pages away.
 */
export function CalendarGrid({ value, bounds = unbounded, onSelect }: {
  value: string;
  bounds?: CalendarDateBounds;
  onSelect: (date: string) => void;
}) {
  const today = formatLocalDate(new Date());
  const [paged, setPaged] = useState<string | null>(null);
  const { lower, upper } = bounds;
  const initialDay = calendarDateBound(value) ?? calendarDateBound(today)!;
  const initialMonth = formatCalendarDate(new Date(Math.max(lower, Math.min(upper, initialDay)))).slice(0, -3);
  const month = paged ?? initialMonth;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" className={navButtonClassName} disabled={month === "0001-01"} onClick={() => setPaged(shiftMonth(month, -1))}>
          <Icon icon={UiArrowLeft} className="text-[12px]" />
        </button>
        <span className="text-xs font-semibold tabular-nums" aria-live="polite">
          {calendarMonth(month).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}
        </span>
        <button type="button" aria-label="Next month" className={navButtonClassName} disabled={!Number.isFinite(calendarMonth(month, 1).getTime())} onClick={() => setPaged(shiftMonth(month, 1))}>
          <Icon icon={UiArrowRight} className="text-[12px]" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {weekdays.map((weekday) => (
          <span key={weekday} className="py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
            {weekday}
          </span>
        ))}
        {monthGrid(month).map(({ date, inMonth, timestamp }) => (
          <button
            key={date}
            type="button"
            aria-label={date}
            aria-pressed={date === value}
            disabled={timestamp < lower || timestamp > upper || date.startsWith("0000-")}
            className={cn(
              "h-7 rounded-md text-[11.5px] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
              date === value
                ? "bg-foreground font-semibold text-background"
                : cn("hover:bg-muted", inMonth ? "text-foreground" : "text-muted-foreground/50"),
              date === today && date !== value && "ring-1 ring-border",
            )}
            onClick={() => {
              setPaged(null);
              onSelect(date);
            }}
          >
            {Number(date.slice(-2))}
          </button>
        ))}
      </div>
    </div>
  );
}
