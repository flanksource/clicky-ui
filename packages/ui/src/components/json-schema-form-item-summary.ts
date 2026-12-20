import { isPlainObject } from "../lib/collections";
import { effectiveProperties } from "./json-schema-form-conditionals";
import { normalizeTone } from "./json-schema-form-tone";
import { branchTitle, matchedUnionBranch, objectUnionBranches } from "./json-schema-form-union-model";
import type {
  ArrayItemAction,
  ArrayItemSpec,
  ArrayItemSummary,
  ArrayItemSummaryPart,
  JsonSchemaObject,
  JsonSchemaProperty,
} from "./json-schema-form-types";

// Property names worth trying for a row title when the schema does not say.
// Ordered most-human-readable first.
const DEFAULT_TITLE_KEYS = ["title", "name", "label", "id", "key"];

const SUMMARY_SEPARATOR = "  ·  ";
const VALUE_SEPARATOR = ", ";

// resolveItemSpec reads the array's `x-item` and fills in every default, so the
// renderer never has to ask whether a key was supplied. With no `x-item` at all
// the result reproduces today's behaviour exactly: an `Item <n>` title and an
// "Add item" button.
export function resolveItemSpec(
  arraySchema: JsonSchemaProperty,
  itemSchema: JsonSchemaProperty | undefined,
): ArrayItemSpec {
  const raw = isPlainObject(arraySchema["x-item"])
    ? (arraySchema["x-item"] as ArrayItemSpec)
    : {};
  const title = stringArray(raw.title);
  const summary = summaryParts(raw.summary);
  const badges = summaryParts(raw.badges);
  const glyph = typeof raw.glyph === "string" ? raw.glyph : autoGlyphKey(itemSchema);
  return {
    title: title.length > 0 ? title : DEFAULT_TITLE_KEYS,
    ...(typeof raw.fallback === "string" && raw.fallback ? { fallback: raw.fallback } : {}),
    ...(summary.length > 0 ? { summary } : {}),
    ...(glyph ? { glyph } : {}),
    ...(typeof raw.badge === "string" && raw.badge ? { badge: raw.badge } : {}),
    ...(badges.length > 0 ? { badges } : {}),
    ...(typeof raw.flag === "string" && raw.flag ? { flag: raw.flag } : {}),
    // Only carried when the schema actually said something: an absent key means
    // every action, while an explicit empty list means none, and those two
    // cannot be told apart once the default has been filled in.
    ...(Array.isArray(raw.actions) ? { actions: itemActions(raw.actions) } : {}),
    noun: firstNonEmpty([raw.noun, itemSchema?.title]) ?? "item",
    nounPlural: firstNonEmpty([raw.nounPlural, arraySchema.title]) ?? "items",
    ...(typeof raw.empty === "string" && raw.empty ? { empty: raw.empty } : {}),
  };
}

const ITEM_ACTIONS: ArrayItemAction[] = ["reorder", "duplicate", "remove"];

function itemActions(value: unknown[]): ArrayItemAction[] {
  return value.filter((entry): entry is ArrayItemAction =>
    ITEM_ACTIONS.includes(entry as ArrayItemAction),
  );
}

// itemActionsAllow is the one question every array display asks of `x-item`, so
// the accordion and the cards never disagree about what a schema permitted.
export function itemActionsAllow(spec: ArrayItemSpec, action: ArrayItemAction): boolean {
  return spec.actions ? spec.actions.includes(action) : true;
}

// itemProperties is the item schema's effective properties — `allOf` members
// included, so items composed of flattened `$ref`s summarize like any other —
// resolved against `value`.
function itemProperties(
  itemSchema: JsonSchemaProperty | undefined,
  value: Record<string, unknown>,
): Record<string, JsonSchemaProperty> {
  if (!itemSchema) return {};
  const common = effectiveProperties(itemSchema as JsonSchemaObject, value).properties;
  // A union item summarizes against the branch it takes, over the properties
  // (and their labels) every branch shares.
  const branch = objectUnionBranches(itemSchema) ? matchedUnionBranch(itemSchema, value) : undefined;
  if (!branch) return common;
  const own = effectiveProperties(branch as JsonSchemaObject, value).properties;
  return Object.fromEntries(
    [...new Set([...Object.keys(common), ...Object.keys(own)])].map((key) => [key, { ...common[key], ...own[key] }]),
  );
}

// autoGlyphKey picks the item property that can colour a row without being told:
// the first enum carrying per-value icons. Keeps a schema that already declares
// x-enum-icons from having to repeat itself in x-item. The spec is one per
// array, so there is no item value to select a conditional branch: only base
// and unconditional properties (and `else` branches, which `{}` selects) count.
function autoGlyphKey(itemSchema: JsonSchemaProperty | undefined): string | undefined {
  for (const [key, prop] of Object.entries(itemProperties(itemSchema, {}))) {
    const icons = prop["x-enum-icons"];
    if (Array.isArray(prop.enum) && icons && Object.keys(icons).length > 0) return key;
  }
  return undefined;
}

// itemSummaryFor derives one collapsed row from the item's raw VALUE — never
// from its rendered fields. A consumer pre-extension may hide a property's
// control entirely (returning null) and still have it appear in the summary.
export function itemSummaryFor({
  item,
  index,
  spec,
  itemSchema,
}: {
  item: unknown;
  index: number;
  spec: ArrayItemSpec;
  itemSchema: JsonSchemaProperty | undefined;
}): ArrayItemSummary {
  const obj = isPlainObject(item) ? item : {};
  // Resolved against this item's own value, as the item's body is rendered,
  // so a property a matching `then`/`else` branch declares labels its chip.
  const props = itemProperties(itemSchema, obj);
  // A union item is one of its branches: an untitled one is named by it ("lint").
  const branch = itemSchema && objectUnionBranches(itemSchema) ? matchedUnionBranch(itemSchema, obj) : undefined;

  const title =
    firstNonEmpty(
      (spec.title ?? DEFAULT_TITLE_KEYS).map((key) => {
        const value = text(obj[key]);
        return value && enumLabel(props[key], value);
      }),
    ) ??
    spec.fallback ??
    (branch && branchTitle(branch)) ??
    `Item ${index + 1}`;

  const summary = (spec.summary ?? [])
    .map((part) => summaryPart(obj, part))
    .filter((s): s is string => !!s)
    .join(SUMMARY_SEPARATOR);

  const badges = (spec.badges ?? [])
    .map((part) => summaryPart(obj, part))
    .filter((s): s is string => !!s);

  // A union item with no glyph property says which branch it took: its icon and title.
  const branchGlyph = branch && !spec.glyph ? unionBranchGlyph(branch) : undefined;
  const glyphValue = spec.glyph ? text(obj[spec.glyph]) : "";
  const glyphProp = spec.glyph ? props[spec.glyph] : undefined;
  const badgeValue = spec.badge ? text(obj[spec.badge]) : "";
  const badgeProp = spec.badge ? props[spec.badge] : undefined;
  const badgeIcon = badgeProp?.["x-enum-icons"]?.[badgeValue];

  return {
    title,
    ...(summary ? { summary } : {}),
    ...(spec.glyph
      ? {
          glyph: {
            ...(glyphProp?.["x-enum-icons"]?.[glyphValue]
              ? { icon: glyphProp["x-enum-icons"][glyphValue] }
              : {}),
            tone: normalizeTone(glyphProp?.["x-enum-tones"]?.[glyphValue]),
            ...(glyphValue ? { label: enumLabel(glyphProp, glyphValue) } : {}),
          },
        }
      : branchGlyph ? { glyph: branchGlyph } : {}),
    ...(badgeValue
      ? {
          badge: {
            ...(badgeIcon ? { icon: badgeIcon } : {}),
            label: enumLabel(badgeProp, badgeValue),
          },
        }
      : {}),
    ...(badges.length > 0 ? { badges } : {}),
    ...(spec.flag && obj[spec.flag] === true ? { flagged: true } : {}),
  };
}

// withBranchIcon completes a host's own summary of a union item: a glyph that
// names no icon takes the matched branch's x-icon, so the host decides tone and
// label while the schema stays the one place a kind's icon is declared.
export function withBranchIcon(summary: ArrayItemSummary, itemSchema: JsonSchemaProperty, item: unknown): ArrayItemSummary {
  if (summary.glyph?.icon || !objectUnionBranches(itemSchema)) return summary;
  const icon = unionBranchGlyph(matchedUnionBranch(itemSchema, isPlainObject(item) ? item : {}) ?? {}).icon;
  return icon ? { ...summary, glyph: { tone: "neutral", ...summary.glyph, icon } } : summary;
}

function unionBranchGlyph(branch: JsonSchemaProperty): NonNullable<ArrayItemSummary["glyph"]> {
  const icon = branch["x-icon"];
  const label = branchTitle(branch);
  return {
    ...(typeof icon === "string" && icon ? { icon } : {}),
    tone: "neutral",
    ...(label ? { label } : {}),
  };
}

// The add row's button text — "Add parameter" when the schema names its noun,
// and the historical "Add item" when it does not.
export function addItemLabel(spec: ArrayItemSpec): string {
  return `Add ${spec.noun ?? "item"}`;
}

export function itemCountLabel(spec: ArrayItemSpec, count: number): string {
  return count === 1
    ? `1 ${spec.noun ?? "item"}`
    : `${count} ${spec.nounPlural ?? "items"}`;
}

// The line above a list: "No items yet" when it is empty, else none — the rows
// themselves show how many there are.
export function emptyListLine(spec: ArrayItemSpec, count: number): string | undefined {
  return count === 0 ? noItemsLabel(spec) : undefined;
}

// The zero-item explanation. Falls back to the array's own description, so a
// schema that already documents the field gets the empty state for free.
export function emptyItemsCopy(
  spec: ArrayItemSpec,
  arraySchema: JsonSchemaProperty,
): string | undefined {
  if (spec.empty) return spec.empty;
  const description = typeof arraySchema.description === "string" ? arraySchema.description.trim() : "";
  return description || undefined;
}

export function noItemsLabel(spec: ArrayItemSpec): string {
  return `No ${spec.nounPlural ?? "items"} yet`;
}

// summaryPart renders one part, substituting the value into a single literal
// `{}` in the pattern. A pattern without `{}` renders as-is (it is a literal),
// and a missing value drops the part rather than leaving a dangling separator.
function summaryPart(
  obj: Record<string, unknown>,
  part: string | ArrayItemSummaryPart,
): string | undefined {
  const { property, pattern } = typeof part === "string" ? { property: part, pattern: undefined } : part;
  const value = text(obj[property]);
  if (!value) return undefined;
  return pattern ? pattern.replace("{}", value) : value;
}

// enumLabel prefers the human label the schema declares for a code, falling back
// to the code itself. Unlike the combobox option list this does NOT render
// "Label (code)" — a chip has room for one of the two, and the label is the one
// worth reading.
function enumLabel(prop: JsonSchemaProperty | undefined, value: string): string {
  const label = prop?.["x-enum-labels"]?.[value];
  return typeof label === "string" && label ? label : value;
}

// text flattens a value to its display string. Arrays join, so a list-valued
// property still reads as one line.
function text(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(VALUE_SEPARATOR);
  if (typeof value === "object") return "";
  return String(value).trim();
}

function stringArray(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string" && !!v);
}

function summaryParts(value: unknown): Array<string | ArrayItemSummaryPart> {
  if (!Array.isArray(value)) return [];
  return (value as unknown[]).flatMap((part): Array<string | ArrayItemSummaryPart> => {
    if (typeof part === "string" && part) return [part];
    if (isPlainObject(part) && typeof part.property === "string" && part.property) {
      return [
        {
          property: part.property,
          ...(typeof part.pattern === "string" && part.pattern ? { pattern: part.pattern } : {}),
        } satisfies ArrayItemSummaryPart,
      ];
    }
    return [];
  });
}

function firstNonEmpty(values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    const trimmed = typeof value === "string" ? value.trim() : "";
    if (trimmed) return trimmed;
  }
  return undefined;
}
