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
  const match = /^(\d{4,}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(value.trim());
  const date = match?.[1];
  if (!date || calendarDateBound(date) === undefined) return { date: "", time: "" };
  return { date, time: match?.[2] ?? "" };
}

export function joinDateTimeValue({ date, time }: { date: string; time: string }) {
  if (!date) return "";
  return time ? `${date}T${time}` : date;
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const padYear = (n: number) => String(n).padStart(4, "0");

/** HTML date bounds are inclusive and ignored when they aren't valid date strings. */
export function calendarDateBound(value: string | number | undefined): number | undefined {
  if (typeof value !== "string") return undefined;
  const match = /^(\d{4,})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (year < 1 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return undefined;
  }
  return date.getTime();
}

/** `YYYY-MM-DD` in the local time zone. */
export function formatLocalDate(date: Date) {
  return `${padYear(date.getFullYear())}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function calendarMonth(month: string, delta = 0) {
  const [year = 0, monthNumber = 1] = month.split("-").map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, monthNumber - 1 + delta, 1);
  return date;
}

export function formatCalendarDate(date: Date) {
  return `${padYear(date.getUTCFullYear())}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function resolveCalendarDate(expression: string, now: Date): number | undefined {
  const value = expression.trim();
  if (/^\d{4,}-\d{2}-\d{2}$/.test(value)) return calendarDateBound(value);

  const resolved = resolveDateMath(value, now);
  return resolved ? calendarDateBound(formatCalendarDate(resolved)) : undefined;
}

/** The 42 days (six Sunday-first weeks) shown for a `YYYY-MM` month, flagging those outside it. */
export function monthGrid(month: string) {
  const first = calendarMonth(month);
  const monthNumber = first.getUTCMonth();
  const offset = first.getUTCDay();
  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(first);
    day.setUTCDate(1 - offset + index);
    return {
      date: formatCalendarDate(day),
      inMonth: day.getUTCMonth() === monthNumber,
      timestamp: day.getTime(),
    };
  }).filter(({ timestamp }) => Number.isFinite(timestamp));
}

/** `YYYY-MM` shifted by `delta` months. */
export function shiftMonth(month: string, delta: number) {
  return formatCalendarDate(calendarMonth(month, delta)).slice(0, -3);
}

/** True when a non-empty value is neither a date nor a date-math expression. */
export function isInvalidDateMath(value: string) {
  return value.trim() !== "" && resolveDateMath(value) === null;
}
