import type { TimeRangePreset, TimeRangePresetGroup } from "../../components/TimeRange";

export const LAST_24_HOURS = { label: "Last 24 hours", from: "now-24h", to: "now" };

export const TIMESTAMP_RANGE_PRESETS: TimeRangePreset[] = [
  { label: "Last 5 minutes", from: "now-5m", to: "now" },
  { label: "Last 15 minutes", from: "now-15m", to: "now" },
  { label: "Last 1 hour", from: "now-1h", to: "now" },
  { label: "Last 6 hours", from: "now-6h", to: "now" },
  LAST_24_HOURS,
  { label: "Last 7 days", from: "now-7d", to: "now" },
  { label: "Last 30 days", from: "now-30d", to: "now" },
];

export type TimestampMode = "auto" | "absolute" | "relative" | "time";

export type TimestampFormat = "relative" | "time" | "short" | "iso" | "precise";

export type TimestampOptions = {
  /** Rendering mode for timestamp cells. */
  mode?: TimestampMode;
  /** Show the full timestamp in a tooltip even for absolute/ISO formats. */
  alwaysShowFullOnHover?: boolean;
  /**
   * When the column is on a DataTable with `autoFilter`, DataTable mounts a
   * "Time range" picker (matching the trace UI) and filters rows whose
   * timestamp falls outside the selected range. Set `false` to suppress.
   */
  autoRangeFilter?: boolean;
  /** Override the trace-style preset list ("Last 15 minutes", etc.). */
  rangePresets?: Array<{ label: string; from: string; to: string } | TimeRangePresetGroup>;
  /** Enable absolute date+time input and timezone selection for range filters. */
  timeEnabled?: boolean;
  /** Default timezone used when encoding absolute date+time range values. */
  timeZone?: string;
  /** Selectable timezones shown when `timeEnabled` is true. */
  timeZones?: string[];
  /**
   * Default range applied on first render. Either side may use date-math
   * (`now-24h`, `now`) or any value parseable by `parseTimestamp`.
   */
  defaultRange?: { from?: string; to?: string };
};

// An all-digit string this long is an epoch, not a year: even in seconds nine
// digits reach back to 1973. Shorter ones ("2026") stay with the date parser.
const EPOCH_STRING = /^\d{9,}$/;

/**
 * epochToMilliseconds names the unit of an epoch by its magnitude: below 1e12 is
 * seconds, below 1e14 milliseconds, below 1e17 microseconds, anything above
 * nanoseconds. Between 1973 and 2100 the four ranges are 3 orders of magnitude
 * apart (seconds ~1e9, ms ~1e12, µs ~1e15, ns ~1e18), so no real instant is
 * ambiguous. The seconds/milliseconds boundary at 1e12 is the one the numeric
 * branch always had; the µs and ns bands are the span-time units Jaeger and
 * OpenTelemetry store, which would otherwise read as a year tens of thousands
 * of years out.
 */
function epochToMilliseconds(epoch: number): number {
  const magnitude = Math.abs(epoch);
  if (magnitude < 1e12) return epoch * 1000;
  if (magnitude < 1e14) return epoch;
  if (magnitude < 1e17) return epoch / 1e3;
  return epoch / 1e6;
}

function validDate(ms: number): Date | null {
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function parseTimestamp(value: unknown): Date | null {
  if (value == null) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

  if (typeof value === "number") return validDate(epochToMilliseconds(value));

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (EPOCH_STRING.test(trimmed)) return validDate(epochToMilliseconds(Number(trimmed)));
    return validDate(new Date(trimmed).getTime());
  }

  return null;
}

const UNIT_MS: Record<string, number> = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
};

const RELATIVE_PATTERN = /^now\s*([+-])\s*(\d+)\s*([smhdwMqy])$/;
const ANCHORED_PATTERN = /^now\/([wMqy])(?:\s*([+-])\s*(\d+)\s*([wMqy]))?$/;

/**
 * Resolves date-math strings to an absolute Date. Recognised forms:
 *   - "now"
 *   - "now-15m", "now-1h", "now+30s", "now-7d", "now-2w" (units: s/m/h/d/w/M/q/y)
 *   - "now/w", "now/M", "now/q", "now/y" with optional calendar offsets
 *   - any value parseable by `parseTimestamp` (ISO, epoch ms/s, Date)
 * The rounding forms start the period in UTC (weeks start on Monday 00:00 UTC), not in the viewer's
 * or a selected time zone. "now/d" is not supported (no day anchor): it is unparseable, so it
 * returns null. Returns null for unparseable or out-of-range input.
 */
export function resolveDateMath(value: unknown, now: Date = new Date()): Date | null {
  if (value == null) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;

    if (trimmed.toLowerCase() === "now") return validDate(now.getTime());

    const anchoredMatch = trimmed.match(ANCHORED_PATTERN);
    if (anchoredMatch) {
      const [, anchor, sign, amount, unit] = anchoredMatch;
      let anchored = startOfPeriod(now, anchor!);
      if (sign && amount && unit) {
        anchored = addPeriod(anchored, unit, Number(amount) * (sign === "-" ? -1 : 1));
      }
      return parseTimestamp(anchored);
    }

    const match = trimmed.match(RELATIVE_PATTERN);
    if (match) {
      const [, sign, amount, unit] = match;
      const calendarUnit = unit!;
      if (isCalendarUnit(calendarUnit)) {
        return parseTimestamp(addPeriod(now, calendarUnit, Number(amount) * (sign === "-" ? -1 : 1)));
      }
      const unitMs = UNIT_MS[calendarUnit.toLowerCase()];
      if (!unitMs) return null;
      const delta = Number(amount) * unitMs * (sign === "-" ? -1 : 1);
      return validDate(now.getTime() + delta);
    }
  }

  return parseTimestamp(value);
}

function isCalendarUnit(unit: string) {
  return unit === "M" || unit === "q" || unit === "y";
}

function startOfPeriod(date: Date, unit: string) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();

  if (unit === "w") {
    const start = new Date(Date.UTC(year, month, day));
    const dayOfWeek = start.getUTCDay();
    const daysSinceMonday = (dayOfWeek + 6) % 7;
    start.setUTCDate(start.getUTCDate() - daysSinceMonday);
    return start;
  }
  if (unit === "M") return new Date(Date.UTC(year, month, 1));
  if (unit === "q") return new Date(Date.UTC(year, Math.floor(month / 3) * 3, 1));
  if (unit === "y") return new Date(Date.UTC(year, 0, 1));
  return new Date(date.getTime());
}

function addPeriod(date: Date, unit: string, amount: number) {
  const next = new Date(date.getTime());
  if (unit === "w") {
    next.setUTCDate(next.getUTCDate() + amount * 7);
  } else if (unit === "M") {
    next.setUTCMonth(next.getUTCMonth() + amount);
  } else if (unit === "q") {
    next.setUTCMonth(next.getUTCMonth() + amount * 3);
  } else if (unit === "y") {
    next.setUTCFullYear(next.getUTCFullYear() + amount);
  } else {
    const unitMs = UNIT_MS[unit.toLowerCase()];
    if (unitMs) next.setTime(next.getTime() + amount * unitMs);
  }
  return next;
}

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

export function chooseTimestampFormat(values: Date[]): TimestampFormat {
  if (values.length === 0) return "iso";

  let min = Infinity;
  let max = -Infinity;
  for (const d of values) {
    const t = d.getTime();
    if (t < min) min = t;
    if (t > max) max = t;
  }
  const span = max - min;

  if (span <= MS_PER_MINUTE) return "relative";

  const minDate = new Date(min);
  const maxDate = new Date(max);

  if (
    minDate.getFullYear() === maxDate.getFullYear() &&
    minDate.getMonth() === maxDate.getMonth() &&
    minDate.getDate() === maxDate.getDate()
  ) {
    return "time";
  }

  if (minDate.getFullYear() === maxDate.getFullYear() && span <= MS_PER_DAY * 365) {
    return "short";
  }

  return "iso";
}

export function formatTimestamp(
  date: Date,
  format: TimestampFormat,
  now: Date = new Date(),
): string {
  switch (format) {
    case "relative":
      return formatRelativeTime(date, now);
    case "time":
      return date.toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    // Events a millisecond apart are what logs and spans are read for.
    case "precise":
      return date.toLocaleString(undefined, {
        month: "short",
        day: "2-digit",
        ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        fractionalSecondDigits: 3,
        hourCycle: "h23",
      });
    case "short":
      return date.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    case "iso":
    default:
      return formatIso(date);
  }
}

function formatIso(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export type RelativeTimeOptions = {
  /**
   * "phrase" (default) reads "30s ago" / "in 5m" / "just now". "token" is the
   * list-row form — now / 5m / 2h / 3d / 4w / 1y, floored so a token never
   * claims the next unit early — for a meta line where "ago" is implied.
   */
  style?: "phrase" | "token";
};

const TOKEN_UNITS: ReadonlyArray<[unit: string, seconds: number]> = [
  ["y", 365 * 86400],
  ["w", 7 * 86400],
  ["d", 86400],
  ["h", 3600],
  ["m", 60],
];

// formatRelativeTime renders a compact "30s ago" / "in 5m" / "just now" string,
// or with style "token" the bare now / 5m / 2h / 3d / 4w token.
export function formatRelativeTime(
  date: Date,
  now: Date = new Date(),
  options: RelativeTimeOptions = {},
): string {
  const diffMs = now.getTime() - date.getTime();
  const future = diffMs < 0;
  const abs = Math.abs(diffMs);
  if (options.style === "token") {
    const seconds = Math.floor(abs / 1000);
    const match = TOKEN_UNITS.find(([, size]) => seconds >= size);
    if (!match) return "now";
    const token = `${Math.floor(seconds / match[1])}${match[0]}`;
    return future ? `in ${token}` : token;
  }
  const sec = Math.round(abs / 1000);

  let value: string;
  if (sec < 1) value = "just now";
  else if (sec < 60) value = `${sec}s`;
  else if (sec < 3600) value = `${Math.round(sec / 60)}m`;
  else if (sec < 86400) value = `${Math.round(sec / 3600)}h`;
  else value = `${Math.round(sec / 86400)}d`;

  if (value === "just now") return value;
  return future ? `in ${value}` : `${value} ago`;
}

// formatDateTimeRelative renders a value as an absolute locale date+time plus a
// parenthesised relative hint, e.g. "Apr 15, 2026, 12:00 PM (2h ago)". It is the
// shared "locale + relative" presentation used for date-typed values across the
// form, filter, and combobox surfaces. Unparseable strings pass through
// unchanged (so a template token or freeform value is preserved); nullish input
// yields an empty string. The hint is dropped when the value reads "just now".
export function formatDateTimeRelative(value: unknown, now: Date = new Date()): string {
  const parsed = parseTimestamp(value);
  if (!parsed) return typeof value === "string" ? value : "";
  const absolute = parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const relative = formatRelativeTime(parsed, now);
  return relative === "just now" ? absolute : `${absolute} (${relative})`;
}

export function modeToFormat(mode: TimestampMode, dataFormat: TimestampFormat): TimestampFormat {
  switch (mode) {
    case "absolute":
      return "iso";
    case "relative":
      return "relative";
    case "time":
      return "time";
    case "auto":
    default:
      return dataFormat;
  }
}
