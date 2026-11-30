import { resolveDateMath } from "../data/cells/timestamp-format";

export type DateMathProps = {
  /**
   * Opt in to date math: the field then also accepts relative expressions such as `now-7d` or
   * `now/M`, and the calendar button opens a menu of presets instead of the native picker alone.
   * Default false.
   */
  dateMath?: boolean;
  /** Expressions offered as presets in the date-math menu; defaults to a set suited to the field. */
  dateMathPresets?: readonly string[];
};

export const DATE_PICKER_DATE_MATH_PRESETS = ["now", "now-1d", "now-7d", "now-30d", "now/w", "now/M"] as const;

export const DATE_TIME_PICKER_DATE_MATH_PRESETS = ["now", "now-15m", "now-1h", "now-24h", "now-7d", "now-30d"] as const;

/** Splits an absolute `YYYY-MM-DD[THH:mm]` value; date math and anything else yields empty parts. */
export function splitDateTimeValue(value: string) {
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(value.trim());
  return { date: match?.[1] ?? "", time: match?.[2] ?? "" };
}

export function joinDateTimeValue({ date, time }: { date: string; time: string }) {
  if (!date) return "";
  return time ? `${date}T${time}` : date;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** `YYYY-MM-DD` in the local time zone. */
export function formatLocalDate(date: Date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** The 42 days (six Sunday-first weeks) shown for a `YYYY-MM` month, flagging those outside it. */
export function monthGrid(month: string) {
  const [year = 0, monthNumber = 1] = month.split("-").map(Number);
  const offset = new Date(year, monthNumber - 1, 1).getDay();
  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(year, monthNumber - 1, 1 - offset + index);
    return { date: formatLocalDate(day), inMonth: day.getMonth() === monthNumber - 1 };
  });
}

/** `YYYY-MM` shifted by `delta` months. */
export function shiftMonth(month: string, delta: number) {
  const [year = 0, monthNumber = 1] = month.split("-").map(Number);
  const shifted = new Date(year, monthNumber - 1 + delta, 1);
  return `${shifted.getFullYear()}-${pad2(shifted.getMonth() + 1)}`;
}

/** True when a non-empty value is neither a date nor a date-math expression. */
export function isInvalidDateMath(value: string) {
  return value.trim() !== "" && resolveDateMath(value) === null;
}
