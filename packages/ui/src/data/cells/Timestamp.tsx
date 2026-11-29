import { cn } from "../../lib/utils";
import { formatTimestamp, parseTimestamp, type TimestampFormat } from "./timestamp-format";

export type TimestampProps = {
  value: unknown;
  format: TimestampFormat;
  showTitleOnHover?: boolean;
  className?: string;
};

function isScalarValue(value: unknown): value is string | number {
  return typeof value === "number" || (typeof value === "string" && value.trim() !== "");
}

export function Timestamp({ value, format, showTitleOnHover = true, className }: TimestampProps) {
  const parsed = parseTimestamp(value);
  if (!parsed) {
    if (!isScalarValue(value)) return <span className={cn("text-muted-foreground", className)}>—</span>;
    // A value is present but is not an instant this cell can read. Showing it
    // verbatim keeps a mis-declared column visible; a dash would pass for "no data".
    return (
      <span
        className={cn("whitespace-nowrap text-destructive", className)}
        title="Not a recognised timestamp"
        data-timestamp-invalid="true"
      >
        {String(value)}
      </span>
    );
  }

  const display = formatTimestamp(parsed, format);
  const title = showTitleOnHover ? parsed.toISOString() : undefined;

  return (
    <span
      className={cn("tabular-nums whitespace-nowrap text-muted-foreground", className)}
      title={title}
    >
      {display}
    </span>
  );
}
