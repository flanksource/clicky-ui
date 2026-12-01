import type { ReactNode } from "react";
import { parseTimestamp, resolveDateMath } from "../data/cells/timestamp-format";
import { Button } from "./button";

// The date-math presets a `format: date-math` field offers: each one
// resolveDateMath understands, so the hint beside the field can show it.
const DATE_MATH_PRESETS = ["now-15m", "now-1h", "now-24h", "now-7d", "now-30d", "now"] as const;

// DateMathControl wraps a date-time input (free text, with a calendar) in the
// preset chips and a line naming the instant a relative expression resolves to
// now — or that the text is neither a date nor date math.
export function DateMathControl({
  label,
  value,
  readOnly,
  onChange,
  children,
}: {
  label: string;
  value: string;
  readOnly: boolean;
  onChange: (next: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {children}
      {readOnly ? null : (
        <div role="group" aria-label={`${label} presets`} className="flex flex-wrap items-center gap-1">
          {DATE_MATH_PRESETS.map((preset) => (
            <Button
              key={preset}
              type="button"
              size="xs"
              variant={value === preset ? "secondary" : "ghost"}
              aria-pressed={value === preset}
              className="font-mono"
              onClick={() => onChange(preset)}
            >
              {preset}
            </Button>
          ))}
        </div>
      )}
      <DateMathStatus value={value} />
    </div>
  );
}

// DateMathStatus names the instant a relative expression resolves to now, or
// that the text is neither a date nor date math. Absolute dates and an empty
// value render nothing.
export function DateMathStatus({ value }: { value: string }) {
  const resolved = value ? resolveDateMath(value) : null;
  if (resolved !== null && parseTimestamp(value) === null) {
    return (
      <span data-testid="date-math-resolved" className="text-xs text-muted-foreground">
        = {resolved.toISOString()}
      </span>
    );
  }
  if (value && resolved === null) {
    return <span className="text-xs text-destructive">Not a date or date-math expression (e.g. now-24h)</span>;
  }
  return null;
}
