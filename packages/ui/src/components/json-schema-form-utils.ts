import { cn } from "../lib/utils";
import { inputSizeClass, type FormSize } from "./json-schema-form-size";
import { effectiveProperties } from "./json-schema-form-conditionals";
import { objectUnionBranches } from "./json-schema-form-union-model";
import type {
  FieldControl,
  FieldOption,
  FormLayout,
  GridColumns,
  JsonSchemaObject,
  JsonSchemaProperty,
} from "./json-schema-form-types";

// Non-size styling shared by every text-like input box; the size token supplies
// height, horizontal padding, and text size (see inputSizeClass).
const INPUT_BASE =
  "w-full min-w-0 rounded-md border border-input bg-background text-foreground outline-none placeholder:text-placeholder disabled:cursor-not-allowed disabled:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring";

export function inputClass(size: FormSize): string {
  return cn(INPUT_BASE, inputSizeClass[size]);
}

// encodeIdPart escapes one path token (or the id prefix) injectively: every
// character outside [A-Za-z0-9] becomes `_<hex char code>_`, and the empty token
// — a legal JSON Schema property name — becomes a lone `_`. The escape is
// self-delimiting (it always starts and ends with `_`, and a literal `_` escapes
// to `_5f_`), so distinct tokens can never share an encoding and `-` stays free
// as a segment separator. Percent-encoding was rejected because `%` in an id,
// while legal HTML, has to be escaped again inside a `#id` CSS selector; this
// alphabet ([A-Za-z0-9_-]) is safe as-is for `document.querySelector`.
function encodeIdPart(value: string): string {
  if (value === "") return "_";
  return value.replace(/[^A-Za-z0-9]/g, (char) => `_${char.charCodeAt(0).toString(16)}_`);
}

// fieldInputId derives a control's DOM id from its JSON-pointer instance path,
// not from its leaf key: a schema that repeats a property name under two parents
// (e.g. /journalLine1/asset and /journalLine2/asset) must not produce the same
// id, or every `label[for]` binds to the first control. Each decoded pointer
// token is escaped with encodeIdPart and joined with "-", so distinct paths
// always produce distinct ids: "/asset-class", "/asset_class", "/asset.class"
// and "/asset/class" are four different ids, and an empty token is preserved
// ("/a//b" ≠ "/a/b"). The prefix is escaped the same way, so prefix "a" + "/b-c"
// cannot collide with prefix "a-b" + "/c".
export function fieldInputId(instancePath: string, prefix?: string): string {
  const tokens = instancePath === "" ? [] : instancePath.replace(/^\//, "").split("/");
  const safe = tokens
    .map((token) => encodeIdPart(token.replaceAll("~1", "/").replaceAll("~0", "~")))
    .join("-");
  return prefix ? `jsf-${encodeIdPart(prefix)}-${safe}` : `jsf-${safe}`;
}

// fieldErrorId names the element that holds a field's validation messages, so a
// control can point at it with aria-describedby.
export function fieldErrorId(fieldId: string): string {
  return `${fieldId}-error`;
}

// fieldAriaProps is the assistive-technology half of a control: the visual `*`
// and red message mean nothing to a screen reader on their own, so every
// editable control spreads these onto its input element.
export function fieldAriaProps(
  field: FieldControl,
  fieldId: string,
): {
  "aria-required"?: true;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
} {
  return {
    ...(field.required ? { "aria-required": true as const } : {}),
    ...(field.invalid ? { "aria-invalid": true as const, "aria-describedby": fieldErrorId(fieldId) } : {}),
  };
}

// comboboxAriaProps is the fieldAriaProps equivalent for Combobox, which takes
// the same state as named props rather than raw aria-* attributes.
export function comboboxAriaProps(
  field: FieldControl,
  fieldId: string,
): { ariaRequired?: true; invalid?: true; describedBy?: string } {
  return {
    ...(field.required ? { ariaRequired: true as const } : {}),
    ...(field.invalid ? { invalid: true as const, describedBy: fieldErrorId(fieldId) } : {}),
  };
}

export function defaultPlaceholder(schema: JsonSchemaProperty): string {
  if (schema.default != null && typeof schema.default !== "object") return String(schema.default);
  const example = schema.examples?.[0];
  if (example != null && typeof example !== "object") return String(example);
  return "";
}

export function toText(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "object") return "";
  return String(value);
}

// toStringArray normalises the committed value of a multi-value control. The
// schema types it as an array of strings, but a form mid-edit can hold anything,
// so a non-string entry is dropped rather than rendered as a broken tag.
export function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string");
}

// rendersAsSection reports whether a field renders as a full-width section
// (ObjectSection) rather than an inline label + value row: objects, table
// maps, and object arrays in every view but the stacked opt-out — the grid and
// the item list the view menu switches between (see ObjectArrayView), and
// cards — outside the properties layout. Keyed on the schema, not the chosen
// view, so switching views never moves the array's heading.
export function rendersAsSection(field: FieldControl, mode: FormLayout["mode"]): boolean {
  return (
    mode !== "properties" &&
    ((field.kind === "object" && field.schema["x-object-display"] !== "row") ||
      field.layout === "table" ||
      field.arrayDisplay === "accordion" ||
      field.arrayDisplay === "cards" ||
      (field.kind === "array" &&
        field.arrayDisplay !== "stacked" &&
        hasObjectItemProperties(field.itemSchema)))
  );
}

// nullableGroupClearable reports whether a nullable container value carries a
// clear-to-null action. A section-rendered container shows it in its header row;
// any other container gets the bordered ClearableFieldGroup around its body.
export function nullableGroupClearable(field: FieldControl, readOnly: boolean): boolean {
  if (readOnly || field.value === null || field.value === undefined) return false;
  const tags =
    field.kind === "array" &&
    (field.arrayDisplay === undefined || field.arrayDisplay === "list") &&
    (Boolean(field.itemSchema?.enum) ||
      ["string", "integer", "number"].includes(String(field.itemSchema?.type)));
  return (
    (["object", "array", "string-map"].includes(field.kind) && !tags) ||
    (field.kind === "lookup" && Boolean(field.lookup?.multi && field.lookup?.hierarchy))
  );
}

// hasObjectItemProperties reports whether an array's items are objects with a
// fixed set of properties — the precondition for both the column-per-property
// table and the summary-row accordion, which need to know the item's shape.
// Read through effectiveProperties, as TableArray reads its columns, so items
// composed only of `allOf` members (flattened `$ref`s) count too.
export function hasObjectItemProperties(
  items: JsonSchemaProperty | undefined,
): boolean {
  if (!items) return false;
  return Object.keys(effectiveProperties(items as JsonSchemaObject, {}).properties).length > 0;
}

// Object-level `x-columns`: how many equal columns to split a stacked object
// into. "auto" fits as many as the width allows. A number is clamped to [1, 12]
// (a standard 12-track grid, so a 3-across row of span-4 fields and a 4-across
// row of span-3 fields share one object); anything invalid is a single column.
export function normalizeColumns(value: unknown): GridColumns {
  if (value === "auto") return "auto";
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(Math.trunc(n), 12);
}

// Per-field `x-col-span`: how many of the object's columns a field occupies.
// "full" spans the whole row. Under `x-columns: "auto"` a numeric span cannot be
// clamped against a track count that only exists at layout time, so it is capped
// at the 12-track maximum instead. Invalid falls back to 1.
export function normalizeColSpan(
  value: unknown,
  columns: GridColumns,
): number | "full" {
  if (value === "full") return "full";
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(Math.trunc(n), columns === "auto" ? 12 : columns);
}

// The `x-columns: "auto"` column floor: wide enough for a labelled control to
// stay readable, narrow enough that a 1440px pane gets three columns, not two.
export const DEFAULT_COLUMN_MIN_WIDTH = "15rem";

// cssLength guards a schema-supplied CSS length before it reaches an inline
// style. Non-strings (and the empty string) fall back rather than emitting a
// declaration the browser will drop.
export function cssLength(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

// withSyntheticValue prepends the current value as an option when it is not in
// the enum, so an out-of-enum value (e.g. a template token) still displays.
export function withSyntheticValue(options: FieldOption[], value: string): FieldOption[] {
  if (!value || options.some((o) => o.value === value)) return options;
  return [{ value, label: value }, ...options];
}

// keyPickerOptions narrows the map-key enum to keys not already used by another
// entry, while always keeping this row's current key so it stays selectable.
export function keyPickerOptions(
  options: FieldOption[],
  usedKeys: string[],
  currentKey: string,
): FieldOption[] {
  const taken = new Set(usedKeys.filter((k) => k !== currentKey));
  return options.filter((o) => !taken.has(o.value));
}

// orderByXOrder reorders property entries by the schema's `x-order` hint: keys
// named there render first (in that order), the rest keep document order. A
// missing/empty hint is a no-op, so document order remains the default.
export function orderByXOrder<T>(entries: [string, T][], order: unknown): [string, T][] {
  if (!Array.isArray(order) || order.length === 0) return entries;
  const rank = new Map(
    order.filter((k): k is string => typeof k === "string").map((k, i) => [k, i]),
  );
  const listed = entries
    .filter(([key]) => rank.has(key))
    .sort((a, b) => rank.get(a[0])! - rank.get(b[0])!);
  const rest = entries.filter(([key]) => !rank.has(key));
  return [...listed, ...rest];
}

// orderByClickyOrder stably sorts property entries by each property's numeric
// `x-clicky-order` (lower first); entries without it keep their incoming order
// after the ordered ones. An explicit index tie-break keeps it stable regardless
// of the engine's sort stability. Unlike the object-level `x-order` array, this
// composes across merged if/then branches because each property carries its own
// order — the right tool when fields come from different (embedded) sources.
export function orderByClickyOrder(
  entries: [string, JsonSchemaProperty][],
): [string, JsonSchemaProperty][] {
  const rank = (prop: JsonSchemaProperty): number => {
    const o = prop["x-clicky-order"];
    return typeof o === "number" ? o : Number.POSITIVE_INFINITY;
  };
  return entries
    .map((entry, index) => ({ entry, index, rank: rank(entry[1]) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((ranked) => ranked.entry);
}

// orderRequiredFirst stably partitions property entries so the keys named in
// `required` come first (in their original order), then the rest (in theirs).
// A stable two-pass partition, so it never reshuffles within either group.
export function orderRequiredFirst<T>(
  entries: [string, T][],
  required: string[],
): [string, T][] {
  const isRequired = new Set(required);
  const head = entries.filter(([key]) => isRequired.has(key));
  const tail = entries.filter(([key]) => !isRequired.has(key));
  return [...head, ...tail];
}

// isEmptyValue reports whether a field's value carries no data, so priority
// sorting can sink unfilled fields and `hideEmpty` can drop them. Empty =
// undefined/null/"" plus empty arrays and objects; `false` and `0` count as
// filled (they are choices).
//
// An object is empty when everything inside it is, not merely when it has no
// keys: a section whose every field is blank carries no more data than a missing
// one, and rendering it as a titled, empty block says otherwise.
export function isEmptyValue(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  if (Array.isArray(value)) return value.every(isEmptyValue);
  if (typeof value === "object") return Object.values(value).every(isEmptyValue);
  return false;
}

// orderByPriority sorts property entries so the fields that matter most surface
// first, ranking each by a score: +2 if required, +1 if its value is non-empty.
// Required-and-filled lead, then required-and-empty, then optional-and-filled,
// then optional-and-empty. Ties keep their incoming order (explicit index
// tie-break, so it does not depend on the engine's sort stability).
export function orderByPriority<T>(
  entries: [string, T][],
  required: string[],
  values: Record<string, unknown>,
): [string, T][] {
  const isRequired = new Set(required);
  const score = (key: string): number =>
    (isRequired.has(key) ? 2 : 0) + (isEmptyValue(values[key]) ? 0 : 1);
  return entries
    .map((entry, index) => ({ entry, index, score: score(entry[0]) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((ranked) => ranked.entry);
}

// softError computes a display-only validation hint, named by the JSON Schema
// keyword it stands for (so a layout can tell missing from wrong). It never
// blocks onChange.
// Consumers suppress the unknown-enum hint by setting allowCustomValue.
export function softError(field: FieldControl): { keyword: string; message: string } | undefined {
  const v = field.value;
  const isEmpty = v === undefined || v === null || v === "";
  if (field.required && isEmpty && !(v === null && field.nullable)) return { keyword: "required", message: "Required" };

  if (field.kind === "number" && typeof field.minimum === "number" && typeof v === "number") {
    if (v < field.minimum) return { keyword: "minimum", message: `Must be ≥ ${field.minimum}` };
  }

  if (field.kind === "enum" && !field.allowCustomValue && !isEmpty) {
    const known = (field.options ?? []).some((o) => o.value === String(v));
    if (!known) return { keyword: "enum", message: "Unknown value (allowed)" };
  }
  return undefined;
}

/**
 * canAddItem / canRemoveItem read the array's maxItems/minItems bounds.
 *
 * The bounds gate the controls rather than validate the value: an array already
 * at or past a bound offers no way to make it worse, but one that arrives
 * outside its bounds is never trapped — removal stays available above minItems
 * whatever the schema says, and an array the producer owns end to end simply
 * declares min === max and offers neither.
 */
export function canAddItem(field: FieldControl, count: number): boolean {
  return field.maxItems === undefined || count < field.maxItems;
}

export function canRemoveItem(field: FieldControl, count: number): boolean {
  return field.minItems === undefined || count > field.minItems || clearsWhenEmptied(field, count - 1);
}

// An optional array whose minItems forbids an empty list (`minItems: 1`: write
// the list or leave the key out) still lets its last item go: removing it clears
// the field rather than writing the `[]` the schema refuses.
function clearsWhenEmptied(field: FieldControl, count: number): boolean {
  return count === 0 && !field.required && (field.minItems ?? 0) > 0;
}

/** The array's value after an edit: an emptied optional array that may not be empty is cleared. */
export function arrayValue(field: FieldControl, next: unknown[]): unknown[] | undefined {
  return clearsWhenEmptied(field, next.length) ? undefined : next;
}

// seedFromSchema produces the initial value for a freshly-added array item or
// object field, honouring an explicit default.
export function seedFromSchema(schema: JsonSchemaProperty): unknown {
  if (schema.default !== undefined) return schema.default;
  // A union of object branches starts empty; the branch that needs no
  // discriminator takes it, and the row's picker chooses another.
  if (objectUnionBranches(schema)) return {};
  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
  if (type === "array") return [];
  if (type === "object") return {};
  if (type === "boolean") return false;
  // Numbers seed as "" so the soft Required hint can show without coercion
  // surprises; the number control coerces on first real input.
  return "";
}
