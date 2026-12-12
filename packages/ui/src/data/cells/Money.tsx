import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

/**
 * How a negative amount is written.
 * - `minus`: `-1,234.50`
 * - `parentheses`: `(1,234.50)`
 * - `drcr`: `1,234.50 Cr` for a negative amount, `1,234.50 Dr` otherwise
 *   (debit-positive, credit-negative).
 */
export type MoneySign = "minus" | "parentheses" | "drcr";

/**
 * App-supplied formatter. It always receives the magnitude (never negative):
 * Money owns the sign convention, the app owns grouping, decimals and the
 * currency symbol, so one convention never fights the other.
 */
export type MoneyFormatter = (magnitude: number, currency?: string) => string;

export type MoneyProps = {
  /** Amount. Decimal strings are accepted; null / undefined show the placeholder. */
  value: number | string | null | undefined;
  /** Passed through to `format` untouched. */
  currency?: string;
  format: MoneyFormatter;
  /** Defaults to `"minus"`. */
  sign?: MoneySign;
  /** Shown for null / undefined. Defaults to an em dash. */
  placeholder?: ReactNode;
  className?: string;
};

const DEFAULT_PLACEHOLDER = "—";

function toAmount(value: number | string): number {
  const amount = typeof value === "string" ? Number(value) : value;
  if (
    (typeof value === "string" && value.trim() === "") ||
    !Number.isFinite(amount)
  ) {
    throw new Error(
      `Money: value ${JSON.stringify(value)} is not a finite amount; pass null or undefined to show the placeholder`,
    );
  }
  return amount;
}

/**
 * A money amount: nowrap, tabular-nums, negative amounts in the `negative`
 * colour token. Right-aligned in a table by `kind: "amount"`; usable standalone
 * anywhere an amount is shown.
 */
export function Money({
  value,
  currency,
  format,
  sign = "minus",
  placeholder = DEFAULT_PLACEHOLDER,
  className,
}: MoneyProps) {
  if (value == null) {
    return (
      <span
        data-testid="money"
        className={cn("whitespace-nowrap text-muted-foreground", className)}
      >
        {placeholder}
      </span>
    );
  }

  const amount = toAmount(value);
  const negative = amount < 0;
  const formatted = format(Math.abs(amount), currency);
  const text =
    sign === "parentheses"
      ? negative
        ? `(${formatted})`
        : formatted
      : sign === "drcr"
        ? `${formatted} ${negative ? "Cr" : "Dr"}`
        : negative
          ? `-${formatted}`
          : formatted;

  return (
    <span
      data-testid="money"
      className={cn(
        "whitespace-nowrap tabular-nums",
        negative && "text-negative",
        className,
      )}
    >
      {text}
    </span>
  );
}
