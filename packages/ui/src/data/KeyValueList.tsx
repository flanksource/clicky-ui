import type { ReactNode } from "react";
import { cn } from "../lib/utils";

export type KeyValueListItem = {
  key: string;
  label: ReactNode;
  value: ReactNode;
  hidden?: boolean;
};

export type KeyValueListProps = {
  items: KeyValueListItem[];
  className?: string;
  rowClassName?: string;
  labelClassName?: string;
  valueClassName?: string;
  emptyMessage?: ReactNode;
  /**
   * `rows` (default) is a bordered list with the label beside the value. `grid` lays the pairs out
   * in two columns from `sm` up, each label above its value, for record-detail sections.
   */
  layout?: "rows" | "grid";
  /** Skip items whose value is null, undefined, "" or "—" so sparse records collapse. Zero and false are kept. */
  hideEmpty?: boolean;
};

const EMPTY_PLACEHOLDER = "—";

function isEmptyValue(value: ReactNode): boolean {
  if (value === null || value === undefined) return true;
  return typeof value === "string" && (value.trim() === "" || value.trim() === EMPTY_PLACEHOLDER);
}

export function KeyValueList({
  items,
  className,
  rowClassName,
  labelClassName,
  valueClassName,
  emptyMessage = "No details",
  layout = "rows",
  hideEmpty = false,
}: KeyValueListProps) {
  const visible = items.filter((item) => !item.hidden && !(hideEmpty && isEmptyValue(item.value)));

  if (visible.length === 0) {
    return <div className="text-sm text-muted-foreground">{emptyMessage}</div>;
  }

  if (layout === "grid") {
    return (
      <dl
        data-layout="grid"
        className={cn("grid grid-cols-1 gap-x-density-6 gap-y-density-3 sm:grid-cols-2", className)}
      >
        {visible.map((item) => (
          <div key={item.key} className={cn("flex min-w-0 flex-col gap-density-1", rowClassName)}>
            <dt className={cn("text-xs uppercase tracking-wide text-muted-foreground", labelClassName)}>
              {item.label}
            </dt>
            <dd className={cn("min-w-0 text-sm text-foreground", valueClassName)}>{item.value}</dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <dl data-layout="rows" className={cn("divide-y divide-border rounded-md border border-border", className)}>
      {visible.map((item) => (
        <div
          key={item.key}
          className={cn(
            "grid grid-cols-[minmax(7rem,12rem)_minmax(0,1fr)] gap-density-3 px-density-3 py-density-2",
            rowClassName,
          )}
        >
          <dt className={cn("text-xs font-medium text-muted-foreground", labelClassName)}>
            {item.label}
          </dt>
          <dd className={cn("min-w-0 text-sm text-foreground", valueClassName)}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
