import { cn } from "../lib/utils";

export type ChipRow = {
  id: string;
  label: string;
  chips: { key: string; label: string; title: string; ariaLabel: string; active: boolean; onSelect: () => void }[];
};

/** Labelled rows of quick picks, each row one joined strip, as range pickers show them. */
export function ChipRows({ rows, label }: { rows: ChipRow[]; label: string }) {
  if (rows.length === 0) return null;
  return (
    <div className="px-3.5 py-3" role="list" aria-label={label}>
      {rows.map((row, index) => (
        <div
          key={row.id}
          className={cn("grid grid-cols-[2rem_1fr] items-center gap-2", index === rows.length - 1 ? "" : "mb-1.5")}
          role="listitem"
        >
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground">{row.label}</span>
          <div className="flex divide-x divide-border overflow-hidden rounded-[5px] border border-border">
            {row.chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                title={chip.title}
                aria-label={chip.ariaLabel}
                aria-pressed={chip.active}
                onClick={chip.onSelect}
                className={cn(
                  "flex-1 min-w-0 px-0 py-1.5 text-center font-mono text-[11.5px] leading-none transition-colors focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  chip.active
                    ? "bg-foreground font-semibold text-background"
                    : "bg-background font-medium text-muted-foreground hover:bg-muted",
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
