import { useState } from "react";
import { Icon } from "../data/Icon";
import { UiArrowLeft, UiArrowRight } from "../icons";
import { cn } from "../lib/utils";
import { formatLocalDate, monthGrid, shiftMonth } from "./date-math";

const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const navButtonClassName =
  "inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * An inline month calendar. `value` is the selected `YYYY-MM-DD` ("" for none); the month shown
 * follows it until the user pages away.
 */
export function CalendarGrid({ value, onSelect }: { value: string; onSelect: (date: string) => void }) {
  const today = formatLocalDate(new Date());
  const [paged, setPaged] = useState<string | null>(null);
  const month = paged ?? (value || today).slice(0, 7);
  const [year = 0, monthNumber = 1] = month.split("-").map(Number);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" className={navButtonClassName} onClick={() => setPaged(shiftMonth(month, -1))}>
          <Icon icon={UiArrowLeft} className="text-[12px]" />
        </button>
        <span className="text-xs font-semibold tabular-nums" aria-live="polite">
          {new Date(year, monthNumber - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" })}
        </span>
        <button type="button" aria-label="Next month" className={navButtonClassName} onClick={() => setPaged(shiftMonth(month, 1))}>
          <Icon icon={UiArrowRight} className="text-[12px]" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {weekdays.map((weekday) => (
          <span key={weekday} className="py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
            {weekday}
          </span>
        ))}
        {monthGrid(month).map(({ date, inMonth }) => (
          <button
            key={date}
            type="button"
            aria-label={date}
            aria-pressed={date === value}
            className={cn(
              "h-7 rounded-md text-[11.5px] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
            {Number(date.slice(8))}
          </button>
        ))}
      </div>
    </div>
  );
}
