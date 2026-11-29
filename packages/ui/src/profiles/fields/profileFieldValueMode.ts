import type { Patch, ProfileColumn } from "../wizard/profileWizardModel";

/**
 * How a column's value is produced: read off a row key, computed by CEL, or
 * selected by a JSONPath. The three are alternatives — commons-db's
 * ColumnDef.Validate rejects source with cel, and cel with jsonpath.
 *
 * `source` belongs to two modes with different meanings: in field mode it is the
 * row key the column is read from, in jsonpath mode it is the root the path is
 * evaluated against. Source with jsonpath is therefore one mode, not a conflict.
 */
export type ValueMode = "field" | "cel" | "jsonpath";

export type ValueModeState =
  | { mode: ValueMode }
  | { mode: "invalid"; keys: string[]; message: string };

type ValueKey = "source" | "cel" | "jsonpath";

const OWNED_KEYS: Record<ValueMode, ValueKey[]> = {
  field: ["source"],
  cel: ["cel"],
  jsonpath: ["jsonpath", "source"],
};

/** The keys only one mode uses. `source` is left out: it is shared, so it never
 *  carries across a switch. */
const EXCLUSIVE_KEYS: Record<ValueMode, ValueKey[]> = {
  field: [],
  cel: ["cel"],
  jsonpath: ["jsonpath"],
};

const ALL_KEYS: ValueKey[] = ["cel", "jsonpath", "source"];

/** The mode a stored column is in, or why it is in none: a column carrying keys
 *  of two modes is reported, never resolved by picking one. */
export function valueModeOf(column: ProfileColumn): ValueModeState {
  const cel = Boolean(column.cel);
  const jsonpath = Boolean(column.jsonpath);
  const source = Boolean(column.source);
  if (cel && (jsonpath || source)) {
    const keys = ALL_KEYS.filter((key) => Boolean(column[key]));
    return {
      mode: "invalid",
      keys,
      message: `This column sets ${keys.join(", ")} together; the server rejects that. Choose how its value is produced to keep one.`,
    };
  }
  if (cel) return { mode: "cel" };
  if (jsonpath) return { mode: "jsonpath" };
  return { mode: "field" };
}

/**
 * The patch that moves a column to `target`, clearing every key the target does
 * not own. The new mode starts empty — including `source`, whose meaning changes
 * between field and jsonpath — except from an invalid column, where the target's
 * own keys are what the author chose to keep.
 */
export function patchForValueMode({
  current,
  target,
}: {
  current: ValueModeState;
  target: ValueMode;
}): Patch<ProfileColumn> {
  if (current.mode === target) return {};
  const keep =
    current.mode === "invalid" ? OWNED_KEYS[target] : EXCLUSIVE_KEYS[target];
  return Object.fromEntries(
    ALL_KEYS.filter((key) => !keep.includes(key)).map((key) => [key, undefined]),
  ) as Patch<ProfileColumn>;
}

/** What field mode is called for the provider the column is read from. */
export function fieldModeLabel(providerType: string | undefined): string {
  switch (providerType) {
    case "opensearch":
    case "opentelemetry":
      return "OpenSearch field";
    case "sql":
      return "Column";
    default:
      return "Field";
  }
}
