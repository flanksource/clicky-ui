import type { FilterBarMultiFilterMode } from "../components/filter-bar-field-utils";
import {
  DURATION_SCALE_MS,
  DURATION_STORAGE_UNITS,
  parseGoDurationMs,
  readDurationNumber,
} from "../lib/duration";

/**
 * A filter selection as one flat, URL-safe record: filter key → comma-joined
 * values, each optionally `!`-prefixed to exclude. It is the one encoding the
 * profile catalog (which syncs it to the URL) and the ad-hoc query browser both
 * speak, so a selection means the same thing wherever it is read.
 */
export type DataTableFilterSelection = Record<string, string>;

// The serialized multi-filter value is a wire contract, not internal state: it
// is packed into a query parameter and parsed server-side by clicky's
// `entity.MultiFilter` (collections.MatchItems semantics — `,` separates
// patterns, a leading `!` negates). That grammar has no escape sequence, so a
// value that itself starts with `!` or contains `,` cannot be expressed on the
// wire at all. Backslash escapes below therefore only ever apply to values the
// server could never represent, leaving every representable value byte
// identical, while making the local parse/serialize pair lossless so an
// *included* "!failed" is not read back as an *exclusion* of "failed" on the
// next render.
//
// WORKAROUND(no-server-escape-syntax): the escapes are understood by this
// module only; a backslash sent to the server is matched literally.
// Correct fix: teach entity.MultiFilter / collections.MatchItems an escape
// sequence, then drop this note.
// Ref: PR review, discussed with user 2026-08-05
//
// Grammar: `\\`, `\!`, `\,` and `\<whitespace>` decode to the bare character; a
// backslash before anything else is literal. Unescaped whitespace around an
// item is trimmed (hand-edited URLs), unescaped `,` separates items, and an
// unescaped leading `!` marks an exclusion. Empty keys are not representable
// and are dropped.
type MultiFilterChar = { char: string; escaped: boolean };

function isMultiFilterEscapable(char: string) {
  return char === "\\" || char === "!" || char === "," || /\s/.test(char);
}

function isUnescapedSpace(entry: MultiFilterChar) {
  return !entry.escaped && /\s/.test(entry.char);
}

function splitMultiFilterItems(value: string): MultiFilterChar[][] {
  const items: MultiFilterChar[][] = [[]];
  for (let index = 0; index < value.length; index++) {
    const char = value[index]!;
    const next = value[index + 1];
    if (char === "\\" && next !== undefined && isMultiFilterEscapable(next)) {
      items[items.length - 1]!.push({ char: next, escaped: true });
      index++;
    } else if (char === ",") {
      items.push([]);
    } else {
      items[items.length - 1]!.push({ char, escaped: false });
    }
  }
  return items.map((item) => {
    let start = 0;
    let end = item.length;
    while (start < end && isUnescapedSpace(item[start]!)) start++;
    while (end > start && isUnescapedSpace(item[end - 1]!)) end--;
    return item.slice(start, end);
  });
}

export function parseMultiFilterValue(
  value: string,
): Record<string, FilterBarMultiFilterMode> {
  const parsed: Record<string, FilterBarMultiFilterMode> = {};
  for (const item of splitMultiFilterItems(value)) {
    if (item.length === 0) continue;
    const excluded =
      item.length > 1 && item[0]!.char === "!" && !item[0]!.escaped;
    const key = (excluded ? item.slice(1) : item)
      .map((entry) => entry.char)
      .join("");
    if (key) parsed[key] = excluded ? "exclude" : "include";
  }
  return parsed;
}

function escapeMultiFilterKey(key: string): string {
  let escaped = "";
  for (let index = 0; index < key.length; index++) {
    const char = key[index]!;
    const isBoundary = index === 0 || index === key.length - 1;
    if (char === ",") {
      escaped += "\\,";
    } else if (char === "\\" && isMultiFilterEscapable(key[index + 1] ?? "")) {
      escaped += "\\\\";
    } else if (isBoundary && /\s/.test(char)) {
      escaped += `\\${char}`;
    } else {
      escaped += char;
    }
  }
  return escaped;
}

export function serializeMultiFilterValue(
  value: Record<string, FilterBarMultiFilterMode>,
): string {
  return Object.entries(value)
    .flatMap(([key, mode]) => {
      if (!key) return [];
      const escaped = escapeMultiFilterKey(key);
      if (mode === "include")
        return [key.startsWith("!") ? `\\${escaped}` : escaped];
      if (mode === "exclude") return [`!${escaped}`];
      return [];
    })
    .join(",");
}

export function splitCommaValues(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * A bounded selection: both edges under one key, each token carrying its own
 * comparison operator. It is the other half of the selection grammar, and the
 * one a range and a time bound share.
 */
export type FilterBoundsValue = {
  min?: string;
  minOperator?: ">" | ">=";
  max?: string;
  maxOperator?: "<" | "<=";
};

export type DurationFilterUnit = "ns" | "us" | "ms" | "s" | "m" | "h";
export type FilterDefaultOperator = ">" | ">=" | "<" | "<=";

export type DurationBoundsValue = FilterBoundsValue & {
  minUnit?: DurationFilterUnit;
  maxUnit?: DurationFilterUnit;
};

/**
 * Reads a bounded selection without collapsing strict comparisons into
 * inclusive ones. Operators are part of the query contract, not decoration.
 */
export function parseBoundsValue(raw: string, defaultOperator?: FilterDefaultOperator): FilterBoundsValue {
  const bounds: FilterBoundsValue = {};
  if (defaultOperator && !raw.trim()) {
    if (defaultOperator.startsWith(">")) bounds.minOperator = defaultOperator as ">" | ">=";
    else bounds.maxOperator = defaultOperator as "<" | "<=";
  }
  for (const token of raw.split(",")) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    const match = /^(>=|>|<=|<)(.+)$/.exec(trimmed) ?? (defaultOperator ? [trimmed, defaultOperator, trimmed] : null);
    if (!match) continue;
    const [, operator, operand] = match;
    if (operator === ">" || operator === ">=") {
      bounds.min = operand!.trim();
      bounds.minOperator = operator;
    } else {
      bounds.max = operand!.trim();
      bounds.maxOperator = operator as "<" | "<=";
    }
  }
  return bounds;
}

export function serializeBoundsValue(value: FilterBoundsValue): string {
  const tokens: string[] = [];
  if (value.min?.trim())
    tokens.push(`${value.minOperator ?? ">="}${value.min.trim()}`);
  if (value.max?.trim())
    tokens.push(`${value.maxOperator ?? "<="}${value.max.trim()}`);
  return tokens.join(",");
}

export function parseDurationBoundsValue(
  raw: string,
  storageUnit: DurationFilterUnit = "ms",
  defaultOperator?: FilterDefaultOperator,
): DurationBoundsValue {
  const bounds = parseBoundsValue(raw, defaultOperator);
  const result: DurationBoundsValue = {
    ...(bounds.minOperator ? { minOperator: bounds.minOperator } : {}),
    ...(bounds.maxOperator ? { maxOperator: bounds.maxOperator } : {}),
  };
  if (bounds.min !== undefined) {
    const { value, unit } = durationOperand(bounds.min, storageUnit);
    result.min = value;
    result.minUnit = unit;
  }
  if (bounds.max !== undefined) {
    const { value, unit } = durationOperand(bounds.max, storageUnit);
    result.max = value;
    result.maxUnit = unit;
  }
  return result;
}

export function serializeDurationBoundsValue(
  value: DurationBoundsValue,
  defaultUnit: DurationFilterUnit = "ms",
): string {
  return serializeBoundsValue({
    ...(value.min?.trim()
      ? {
          min: `${value.min.trim()}${value.minUnit ?? defaultUnit}`,
          ...(value.minOperator ? { minOperator: value.minOperator } : {}),
        }
      : {}),
    ...(value.max?.trim()
      ? {
          max: `${value.max.trim()}${value.maxUnit ?? defaultUnit}`,
          ...(value.maxOperator ? { maxOperator: value.maxOperator } : {}),
        }
      : {}),
  });
}

/**
 * A bound as the control shows it. A bound written in one unit ("100ms") keeps
 * that unit, so the control reads back what the user chose; the server converts
 * it to the column's storage unit. A bare number is already in the storage
 * unit, and a compound duration ("2m30s") has no single unit, so it is shown in
 * the storage unit.
 */
function durationOperand(
  operand: string,
  storageUnit: DurationFilterUnit,
): { value: string; unit: DurationFilterUnit } {
  const trimmed = operand.trim();
  const signed = trimmed[0] === "+" || trimmed[0] === "-";
  const sign = trimmed[0] === "-" ? -1 : 1;
  const unsigned = signed ? trimmed.slice(1) : trimmed;

  const number = readDurationNumber(unsigned, 0);
  if (number?.next === unsigned.length) return { value: trimmed, unit: storageUnit };
  const written = number ? unsigned.slice(number.next).replace(/^[µμ]s$/, "us") : "";
  if (number && (DURATION_STORAGE_UNITS as readonly string[]).includes(written))
    return { value: trimmed.slice(0, trimmed.length - (unsigned.length - number.next)), unit: written as DurationFilterUnit };

  const totalMs = parseGoDurationMs(unsigned);
  if (totalMs === null) throw new Error(`Invalid duration bound ${operand}`);
  return { value: formatDurationNumber((sign * totalMs) / DURATION_SCALE_MS[storageUnit]), unit: storageUnit };
}

function formatDurationNumber(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : String(Number(value.toFixed(9)));
}

/**
 * Writes a serialized value into a selection, dropping the key when it is
 * empty. An absent key and a key holding "" would send different query strings
 * for the same "nothing selected", so only one of them is ever built.
 */
export function updateFilterSelection(
  selection: DataTableFilterSelection,
  key: string,
  serialized: string,
): DataTableFilterSelection {
  const next = { ...selection };
  if (serialized) {
    next[key] = serialized;
  } else {
    delete next[key];
  }
  return next;
}
