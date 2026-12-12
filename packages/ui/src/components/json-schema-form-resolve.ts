import { createElement, type ReactNode } from "react";
import type {
  ArrayDisplay,
  EnumDisplay,
  FieldControl,
  FieldOption,
  HelpDisplay,
  JsonSchemaObject,
  JsonSchemaProperty,
  LookupDescriptor,
  ScalarItemType,
} from "./json-schema-form-types";
import { isPlainObject } from "../lib/collections";
import { effectiveProperties } from "./json-schema-form-conditionals";
import { LabelIcon } from "../data/Icon";
import { resolveItemSpec } from "./json-schema-form-item-summary";
import { isFieldTone } from "./json-schema-form-tone";
import { unionBranches } from "./json-schema-form-union-model";
import { nullableSchema } from "./json-schema-form-nullable-model";
import type { ResolvedFormExtensions } from "./json-schema-form-extension-api";

// isOpenStringMap reports whether a property is an object whose entries are
// described by a sub-schema in `additionalProperties` (a typed key/value map) or
// by `patternProperties` (a per-key-pattern value map). Either makes it an
// editable key/value control rather than a fixed-property sub-form.
export function isOpenStringMap(prop: JsonSchemaProperty): boolean {
  if (!schemaRendersAsObject(prop)) return false;
  if (
    typeof prop.additionalProperties === "object" &&
    prop.additionalProperties !== null
  ) {
    return true;
  }
  return (
    !!prop.patternProperties && Object.keys(prop.patternProperties).length > 0
  );
}

// patternSchemasOf compiles a schema's `patternProperties` into the ordered
// {pattern, schema} list the string-map control matches keys against.
function patternSchemasOf(
  prop: JsonSchemaProperty,
): { pattern: string; schema: JsonSchemaProperty }[] | undefined {
  const pp = prop.patternProperties;
  if (!pp || Object.keys(pp).length === 0) return undefined;
  return Object.entries(pp).map(([pattern, schema]) => ({ pattern, schema }));
}

function schemaHasType(prop: JsonSchemaProperty, type: string): boolean {
  if (Array.isArray(prop.type)) return prop.type.includes(type as never);
  return prop.type === type;
}

// schemaRendersAsObject accepts schemas that omit `type` but use object-only
// keywords, including composed schemas whose local refs were rehydrated into
// unconditional allOf members. An explicit incompatible type always wins.
export function schemaRendersAsObject(prop: JsonSchemaProperty): boolean {
  if (schemaHasType(prop, "object")) return true;
  if (prop.type !== undefined) return false;
  if (
    prop.properties !== undefined ||
    prop.required !== undefined ||
    prop.additionalProperties !== undefined ||
    prop.patternProperties !== undefined ||
    prop.propertyNames !== undefined ||
    prop.unevaluatedProperties !== undefined
  ) {
    return true;
  }
  return (
    prop.allOf?.some(
      (clause) =>
        clause.if === undefined &&
        clause.then === undefined &&
        schemaRendersAsObject(clause as JsonSchemaProperty),
    ) ?? false
  );
}

export function enumOptions(prop: JsonSchemaProperty): FieldOption[] {
  const labels = prop["x-enum-labels"];
  const icons = prop["x-enum-icons"];
  const descriptions = prop["x-enum-descriptions"];
  const tones = prop["x-enum-tones"];
  return (prop.enum ?? []).map((v) => {
    const value = String(v);
    const desc = labels?.[value];
    const icon = icons?.[value];
    const description = descriptions?.[value];
    const tone = tones?.[value];
    const named = typeof desc === "string" && desc && desc !== value;
    return {
      value,
      label: named ? `${desc} (${value})` : value,
      ...(named ? { name: desc } : {}),
      ...(typeof icon === "string" && icon ? { icon } : {}),
      ...(typeof description === "string" && description
        ? { description }
        : {}),
      ...(isFieldTone(tone) ? { tone } : {}),
    };
  });
}

// enumDisplay resolves how an enum should render: an explicit `x-enum-display`
// wins; otherwise an enum carrying `x-enum-icons` defaults to the icon grid.
// Returns undefined to keep the combobox default.
function enumDisplay(prop: JsonSchemaProperty): EnumDisplay | undefined {
  const d = prop["x-enum-display"];
  if (d === "combobox" || d === "radio" || d === "grid" || d === "segmented")
    return d;
  const icons = prop["x-enum-icons"];
  if (icons && Object.keys(icons).length > 0) return "grid";
  return undefined;
}

function arrayDisplay(prop: JsonSchemaProperty): ArrayDisplay | undefined {
  const d = prop["x-array-display"];
  return d === "filter-pills" ||
    d === "accordion" ||
    d === "cards" ||
    d === "stacked" ||
    d === "list"
    ? d
    : undefined;
}

// helpDisplay reads the per-field `x-help-display` override. Returns undefined
// to defer to the form-level FormLayout.help.
function helpDisplay(prop: JsonSchemaProperty): HelpDisplay | undefined {
  const d = prop["x-help-display"];
  return d === "inline" || d === "hover" ? d : undefined;
}

export function schemaHelper(prop: JsonSchemaProperty): string | undefined {
  const description =
    typeof prop.description === "string" ? prop.description.trim() : "";
  const help = prop["x-help"];
  const helpBody =
    isPlainObject(help) && typeof help.body === "string"
      ? help.body.trim()
      : "";

  if (description && helpBody && helpBody !== description) {
    return `${description} ${helpBody}`;
  }
  return description || helpBody || undefined;
}

// adornmentNode builds a prefix/suffix node from the x-input-*[-icon] extensions:
// a runtime icon name wins, else static text. Returns undefined when neither set.
function adornmentNode(iconName: unknown, text: unknown): ReactNode {
  if (typeof iconName === "string" && iconName) {
    // Match the library's InputField field-icon convention (16px, muted/70) so a
    // schema-driven field lines up with a hand-built one.
    return createElement(LabelIcon, {
      icon: iconName,
      className: "size-4 text-muted-foreground/70",
    });
  }
  if (typeof text === "string" && text) {
    return createElement(
      "span",
      { className: "text-sm text-muted-foreground" },
      text,
    );
  }
  return undefined;
}

// Combine literal choices across scalar branches, including enum-or-template unions.
export function enumBranch(
  prop: JsonSchemaProperty,
): JsonSchemaProperty | undefined {
  const branches = [...(prop.anyOf ?? []), ...(prop.oneOf ?? [])];
  const literalsOnly = branches.every((branch) => branch.enum?.length || typeof branch.const === "string");
  const choices = branches.filter((branch) => branch.enum?.length || (literalsOnly && typeof branch.const === "string"));
  const first = choices[0];
  if (!first) return undefined;
  return {
    ...first,
    enum: [...new Set(choices.flatMap((branch) => branch.enum ?? [branch.const]))],
    "x-enum-labels": Object.assign({}, ...choices.map((branch) => branch["x-enum-labels"])),
    "x-enum-icons": Object.assign({}, ...choices.map((branch) => branch["x-enum-icons"])),
    "x-enum-descriptions": Object.assign({}, ...choices.map((branch) => branch["x-enum-descriptions"])),
  };
}

// lookupDescriptor reads the `x-clicky-lookup` extension into a LookupDescriptor,
// returning undefined when the keyword is absent or lacks its required url/filter.
function lookupDescriptor(
  prop: JsonSchemaProperty,
): LookupDescriptor | undefined {
  const raw: unknown = prop["x-clicky-lookup"];
  if (!isPlainObject(raw)) return undefined;
  if (typeof raw.url !== "string" || typeof raw.filter !== "string")
    return undefined;
  return raw as unknown as LookupDescriptor;
}

export interface ResolveControlArgs {
  key: string;
  prop: JsonSchemaProperty;
  required: boolean;
  value: unknown;
  onChange: (next: unknown) => void;
  // The form's registered custom formats. A property whose standard `format` is
  // registered resolves as kind "custom"; any other format resolves as before.
  extensions?: Pick<ResolvedFormExtensions, "formats">;
}

// resolveControl infers a base, render-ready FieldControl from a property
// schema. It keys off schema keywords only — never the field name: ascode/token
// heuristics are layered on by consumer pre-extensions. The one exception is the
// standard `format: date`/`date-time` keyword, which is a schema-declared signal
// (not a name guess) and so drives a date control directly. First match wins.
export function resolveControl(args: ResolveControlArgs): FieldControl {
  const nonNull = nullableSchema(args.prop);
  if (nonNull) return { ...resolveControl({ ...args, prop: nonNull }), nullable: true };
  const { key, prop, required, value, onChange } = args;
  const labelIcon = prop["x-icon"];
  const xLayout = prop["x-layout"];
  // Any named layout is kept: a built-in override, or a layout engine a form
  // extension registered. buildField rejects a name nothing registered.
  const explicitLayout = typeof xLayout === "string" && xLayout !== "" ? xLayout : undefined;
  // `x-label-position` is a friendlier alias over the same per-field layout knob:
  // "top" stacks the label above the value; "left" forces inline. `x-layout` wins.
  const labelPosition = prop["x-label-position"];
  const layout =
    explicitLayout ??
    (labelPosition === "top"
      ? "stack"
      : labelPosition === "left"
        ? "inline"
        : undefined);
  const prefix = adornmentNode(
    prop["x-input-prefix-icon"],
    prop["x-input-prefix"],
  );
  const suffix = adornmentNode(
    prop["x-input-suffix-icon"],
    prop["x-input-suffix"],
  );
  const labelClassName =
    typeof prop["x-label-classes"] === "string"
      ? prop["x-label-classes"]
      : undefined;
  const inputClassName =
    typeof prop["x-input-classes"] === "string"
      ? prop["x-input-classes"]
      : undefined;
  const colSpan =
    prop["x-col-span"] === "full"
      ? ("full" as const)
      : typeof prop["x-col-span"] === "number" &&
          Number.isFinite(prop["x-col-span"])
        ? prop["x-col-span"]
        : undefined;
  const keyOptions = keyOptionsFor(prop);
  const helper = schemaHelper(prop);
  const helpMode = helpDisplay(prop);
  const base: FieldControl = {
    key,
    kind: "string",
    // An explicit empty title is a field saying it needs no label of its own —
    // its host already named it. Only a MISSING title falls back to the key.
    label: typeof prop.title === "string" ? prop.title : key,
    required,
    schema: prop,
    value,
    onChange,
    ...(prop.readOnly === true ? { readOnly: true } : {}),
    ...(prop.writeOnly === true ? { writeOnly: true } : {}),
    ...(prop["x-disabled"] === true ? { disabled: true } : {}),
    ...(typeof prop.description === "string"
      ? { description: prop.description }
      : {}),
    ...(helper ? { helper } : {}),
    ...(helpMode ? { helpDisplay: helpMode } : {}),
    ...(labelIcon != null && labelIcon !== ""
      ? { labelIcon: labelIcon as FieldControl["labelIcon"] }
      : {}),
    ...(layout ? { layout } : {}),
    ...(prefix ? { prefix } : {}),
    ...(suffix ? { suffix } : {}),
    ...(labelClassName ? { labelClassName } : {}),
    ...(inputClassName ? { inputClassName } : {}),
    ...(colSpan != null ? { colSpan } : {}),
  };

  // A format a form extension registered renders through that extension, ahead
  // of every structural inference below (the extension owns the control). The
  // `x-clicky-component` tag selects the same registry, for schemas that must
  // keep a standard `format` (or none) and name the control separately. The
  // format wins when both match.
  if (typeof prop.format === "string" && args.extensions?.formats.has(prop.format)) {
    return { ...base, kind: "custom", format: prop.format };
  }
  const component = prop["x-clicky-component"];
  if (typeof component === "string" && args.extensions?.formats.has(component)) {
    return { ...base, kind: "custom", format: component };
  }

  // An `x-clicky-lookup` field is an async entity-reference picker: options load
  // lazily from another entity's list endpoint. Single-select also allows
  // free-form entry so a typed value outside the option set still commits.
  const lookup = lookupDescriptor(prop);
  if (lookup) {
    return {
      ...base,
      kind: "lookup",
      lookup,
      options: [],
      allowCustomValue: lookup.multi !== true,
    };
  }
  if (prop.format === "json") return { ...base, kind: "json" };
  if (unionBranches(prop).length > 1) return { ...base, kind: "union" };
  if (Array.isArray(prop.enum) && prop.enum.length > 0) {
    const display = enumDisplay(prop);
    return {
      ...base,
      kind: "enum",
      options: enumOptions(prop),
      ...(display ? { display } : {}),
    };
  }
  // A value-or-template union: the enum lives in an anyOf/oneOf branch alongside
  // free-form branches. Render it as a dropdown using that branch's enum; the
  // free-form branches are honoured via a consumer's allowCustomValue pre-ext.
  const branch = enumBranch(prop);
  if (branch) {
    return { ...base, kind: "enum", options: enumOptions(branch) };
  }
  const templateBranch = prop.anyOf?.find((part) => part.type === "string" && typeof part.pattern === "string");
  if (prop.anyOf?.length === 2 && templateBranch) {
    const nativeBranch = prop.anyOf.find((part) => part !== templateBranch);
    if (nativeBranch && (nativeBranch.type === "number" || nativeBranch.type === "integer" || nativeBranch.type === "boolean" || nativeBranch.format === "date" || nativeBranch.format === "date-time")) {
      const nativeSchema = { ...prop, ...nativeBranch };
      delete nativeSchema.anyOf;
      return resolveControl({ ...args, prop: nativeSchema });
    }
  }
  // A schema-declared date/date-time string renders as a date control;
  // date-math adds relative presets and keeps expressions such as now-24h.
  if (prop.format === "date" || prop.format === "date-time" || prop.format === "date-math") {
    return { ...base, kind: "date", dateFormat: prop.format };
  }
  // A long-form string declares `format: textarea` to render a multi-line box.
  if (prop.format === "textarea" && schemaHasType(prop, "string")) {
    return { ...base, kind: "textarea" };
  }
  // A markdown string declares `format: md` to render the MDXEditor-backed
  // editor. Plugin toggles live under `x-md-editor` so schema authors can keep
  // the format signal standard-sized and the editor behavior explicit.
  if (prop.format === "md" && schemaHasType(prop, "string")) {
    const markdownOptions = prop["x-md-editor"];
    return {
      ...base,
      kind: "markdown",
      ...(isPlainObject(markdownOptions) ? { markdownOptions } : {}),
    };
  }
  if (schemaHasType(prop, "boolean")) {
    return { ...base, kind: "boolean" };
  }
  if (schemaHasType(prop, "integer") || schemaHasType(prop, "number")) {
    return {
      ...base,
      kind: "number",
      coerceNumber: true,
      // A percent number carries a static "%" unit shown inside the input.
      ...(prop.format === "percent" ? { unit: "%" } : {}),
      ...(typeof prop.minimum === "number" ? { minimum: prop.minimum } : {}),
    };
  }
  if (schemaHasType(prop, "array")) {
    const display = arrayDisplay(prop);
    const itemSchema = prop.items;
    return {
      ...base,
      kind: "array",
      ...(itemSchema ? { itemSchema } : {}),
      ...(typeof prop.minItems === "number" ? { minItems: prop.minItems } : {}),
      ...(typeof prop.maxItems === "number" ? { maxItems: prop.maxItems } : {}),
      ...(display ? { arrayDisplay: display } : {}),
      ...(display === "accordion" ? { itemSpec: resolveItemSpec(prop, itemSchema) } : {}),
      // An accordion reuses the array's description as the zero-item copy in its
      // add row, so a paragraph of the same sentence directly above would be a
      // literal duplicate. The schema can still say otherwise.
      ...(display === "accordion" && !helpMode ? { helpDisplay: "hover" as const } : {}),
      // An enum item schema makes the whole array a list of choices, whichever
      // display renders it (tags by default, filter pills on request), so the
      // options — labels, icons, tones and all — always resolve.
      ...(itemSchema && Array.isArray(itemSchema.enum)
        ? { options: enumOptions(itemSchema) }
        : {}),
      ...(layout ? { layout } : {}),
    };
  }
  // An open map: object whose entries are described by an additionalProperties
  // sub-schema and/or per-key patternProperties. Renders as editable key/value
  // rows (+ any known properties), with the value form resolved per key.
  if (isOpenStringMap(prop)) {
    const addl =
      typeof prop.additionalProperties === "object" &&
      prop.additionalProperties !== null
        ? (prop.additionalProperties as JsonSchemaProperty)
        : undefined;
    const patterns = patternSchemasOf(prop);
    // A constrained picker (propertyNames enum) or patternProperties still lets
    // the author ADD keys — the additions are limited to the allowed set, not
    // free-form — so `additionalProperties: false` doesn't disable "Add field"
    // in that case. It only closes a plain open map with no key constraints.
    const allowExtraKeys =
      keyOptions || patterns ? true : prop.additionalProperties !== false;
    return {
      ...base,
      kind: "string-map",
      ...(addl ? { valueSchema: addl } : {}),
      ...(patterns ? { valuePatternSchemas: patterns } : {}),
      ...(prop.properties ? { knownProperties: prop.properties } : {}),
      allowExtraKeys,
      ...(keyOptions ? { keyOptions } : {}),
      ...(layout ? { layout } : {}),
    };
  }
  // A structured object: fixed `properties`, not an open map. Renders as a
  // nested sub-form (labels, required, if/then) — recursed into by the renderer.
  if (schemaRendersAsObject(prop)) {
    const valueObject = isPlainObject(value) ? value : {};
    const objectFields = effectiveProperties(
      prop as JsonSchemaObject,
      valueObject,
    );
    if (Object.keys(objectFields.properties).length > 0 || prop.properties) {
      return {
        ...base,
        kind: "object",
        objectProperties: objectFields.properties,
        ...(objectFields.required.length > 0
          ? { objectRequired: objectFields.required }
          : {}),
        ...(layout ? { layout } : {}),
      };
    }
  }
  // A bare object with neither properties nor an additionalProperties schema:
  // treat as an open string map unless explicitly closed.
  if (schemaRendersAsObject(prop)) {
    return {
      ...base,
      kind: "string-map",
      allowExtraKeys: prop.additionalProperties !== false,
      ...(keyOptions ? { keyOptions } : {}),
      ...(layout ? { layout } : {}),
    };
  }
  return base;
}

// keyOptionsFor resolves the strict map-key picker options from a map schema's
// `propertyNames.enum` (e.g. an AsCode-constrained key set). Returns undefined
// when the keys are unconstrained, so the key stays free-text.
function keyOptionsFor(prop: JsonSchemaProperty): FieldOption[] | undefined {
  const pn = prop.propertyNames as JsonSchemaProperty | undefined;
  if (!pn || !Array.isArray(pn.enum) || pn.enum.length === 0) return undefined;
  return enumOptions(pn);
}

// isFlatTagList reports whether an array renders as ONE tag combobox — a choice
// list, a scalar list or a multi lookup — rather than a control per item. Such a
// list is empty until a tag is committed: it has no "first item" to seed, so
// seeding one would show a blank tag.
export function isFlatTagList(prop: JsonSchemaProperty): boolean {
  const lookup = lookupDescriptor(prop);
  if (lookup) return lookup.multi === true;
  const display = arrayDisplay(prop);
  if (display === "stacked" || display === "filter-pills") return false;
  const items = prop.items;
  if (Array.isArray(items?.enum)) return items.enum.length > 0;
  return scalarItemsType(items) !== undefined;
}

// scalarItemsType returns the scalar type an array's items hold — the case the
// array renders as ONE tag list rather than a control per item — or undefined
// when the items need a real per-item control. Anything carrying an
// enum/const/properties/items/additionalProperties/allOf has a richer shape (an
// enum array is a list of choices, and takes the option-backed branch instead).
export function scalarItemsType(
  items: JsonSchemaProperty | undefined,
): ScalarItemType | undefined {
  if (!items) return "string"; // untyped items default to string tags
  if (
    items.enum !== undefined ||
    items.const !== undefined ||
    items.properties !== undefined ||
    items.items !== undefined ||
    items.additionalProperties !== undefined ||
    items.allOf !== undefined ||
    items.oneOf !== undefined || items.anyOf !== undefined
  ) {
    return undefined;
  }
  if (items.type === undefined || schemaHasType(items, "string")) return "string";
  if (schemaHasType(items, "integer")) return "integer";
  if (schemaHasType(items, "number")) return "number";
  return undefined;
}
