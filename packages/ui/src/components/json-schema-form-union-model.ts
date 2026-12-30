import type { JsonSchemaConditional, JsonSchemaProperty } from "./json-schema-form-types";
import { isPlainObject } from "../lib/collections";

// A branch that is itself only a union (a named `oneOf` of answers) contributes
// its own branches, so nested unions surface as one flat choice list instead of
// stacked selectors that each re-match the same value.
export function flattenBranches(branches: JsonSchemaProperty[]): JsonSchemaProperty[] {
  return branches.flatMap((branch) => {
    const nested = branch.oneOf ?? branch.anyOf;
    const own = branch.type !== undefined || branch.properties !== undefined || branch.const !== undefined || branch.enum !== undefined;
    return nested && !own ? flattenBranches(nested) : [branch];
  });
}

export function unionBranches(schema: JsonSchemaProperty): JsonSchemaProperty[] {
  const declared = schema.oneOf ?? schema.anyOf;
  const branches = declared && flattenBranches(declared);
  if (branches && branches.length > 1) {
    const types = branches.map(branchType);
    const template = branches.length === 2 && branches.some((part) => part.type === "string" && part.pattern);
    const distinct = new Set(branches.map(branch => `${branch.format ?? ""}:${branch.title ?? ""}`)).size > 1;
    if (!template && (distinct || new Set(types).size > 1 || types.includes("object") || types.includes("array"))) return branches;
  }
  if (Array.isArray(schema.type) && schema.type.length > 1) return schema.type.map((type) => ({ type }));
  return [];
}

// objectUnionBranches returns the branches of a union whose every branch is an
// object (a step list over many kinds), or undefined for any other schema. Such
// an item renders as one row whose body picks the branch.
export function objectUnionBranches(schema: JsonSchemaProperty | undefined): JsonSchemaProperty[] | undefined {
  if (!schema || (!schema.oneOf && !schema.anyOf)) return undefined;
  const branches = unionBranches(schema);
  return branches.length > 1 && branches.every((branch) => branchType(branch) === "object") ? branches : undefined;
}

// matchedUnionBranch is the branch a value takes, or undefined when none matches.
export function matchedUnionBranch(schema: JsonSchemaProperty, value: unknown): JsonSchemaProperty | undefined {
  return unionBranches(schema).find((branch) => matchesUnionBranch(branch, value));
}

// carryOverToBranch keeps the values of an object the target branch declares,
// with the target's discriminator consts, when an object item changes branch:
// the shared fields (a step's name) survive, the old branch's own fields go.
// Only the consts are written: the branch's defaults stay implied, so changing
// a step's kind does not fill the document with every option's default.
export function carryOverToBranch(target: JsonSchemaProperty, value: unknown): unknown {
  const { properties } = branchProperties(target);
  const consts = Object.entries(properties).filter(([, prop]) => prop.const !== undefined).map(([key, prop]) => [key, prop.const]);
  const kept = isPlainObject(value)
    ? Object.entries(value).filter(([key, item]) => {
        const prop = Object.hasOwn(properties, key) ? properties[key] : undefined;
        if (prop === undefined || prop.const !== undefined) return false;
        const typed = prop.type !== undefined || prop.enum !== undefined || prop.oneOf !== undefined || prop.anyOf !== undefined;
        return !typed || matchesUnionBranch(prop, item);
      })
    : [];
  return { ...Object.fromEntries(consts), ...Object.fromEntries(kept) };
}

// A plain string: no enum, const, pattern or format to keep a value apart from
// any other text, so one value and a list of them are the same field.
function plainString(schema: JsonSchemaProperty): boolean {
  return schema.type === "string" && schema.enum === undefined && schema.const === undefined
    && schema.pattern === undefined && schema.format === undefined;
}

/**
 * The array branch of a `string | string[]` union — one value or several of
 * the same kind, which reads as one tag list rather than a format switch — or
 * undefined for any other union.
 */
export function stringListBranch(branches: JsonSchemaProperty[]): JsonSchemaProperty | undefined {
  if (branches.length !== 2) return undefined;
  const list = branches.find((branch) => branch.type === "array");
  const one = branches.find((branch) => branch !== list);
  if (!list || !one || !plainString(one)) return undefined;
  const items = list.items;
  return items === undefined || plainString(items) ? list : undefined;
}

/** A `string | string[]` value as the tags it holds; an empty string holds none. */
export function stringListTags(value: unknown): unknown {
  if (typeof value === "string") return value === "" ? [] : [value];
  return value ?? [];
}

/** Tags back to the union's value: one tag is the string form, more an array, none unset. */
export function stringListValue(tags: unknown): unknown {
  if (!Array.isArray(tags)) return tags;
  if (tags.length === 0) return undefined;
  return tags.length === 1 && typeof tags[0] === "string" ? tags[0] : tags;
}

export function branchType(schema: JsonSchemaProperty): string {
  if (schema.const === null) return "null";
  if (schema.const !== undefined) return typeof schema.const;
  if (schema.properties || schema.additionalProperties || Object.keys(branchProperties(schema).properties).length) return "object";
  return schema.type?.toString() ?? "value";
}

export function branchTitle(schema: JsonSchemaProperty): string | undefined {
  return schema.title ?? schema.allOf?.find((member) => member.title)?.title;
}

const TYPE_LABELS: Record<string, string> = {
  string: "Text", number: "Number", integer: "Number", boolean: "Yes / No",
  array: "List", object: "Object", null: "None",
};

// branchName names an untitled branch by what it holds: its one allowed value
// (`all`), a choice of values, or its type.
function branchName(schema: JsonSchemaProperty): string {
  const only = schema.const !== undefined ? [schema.const] : schema.enum;
  if (only?.length === 1 && only[0] !== null) {
    const value = String(only[0]);
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
  if (only && only.length > 1) return "Choice";
  const type = branchType(schema);
  return TYPE_LABELS[type] ?? type;
}

// branchLabels labels each union branch for its picker: its title, else a name
// for what it holds. Labels two branches would share are numbered.
export function branchLabels(branches: JsonSchemaProperty[]): string[] {
  const names = branches.map((branch) => branchTitle(branch) ?? branchName(branch));
  const seen = new Map<string, number>();
  return names.map((name) => {
    if (names.filter((other) => other === name).length === 1) return name;
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return `${name} ${n}`;
  });
}

// branchProperties merges a branch's own properties with its unconditional
// `allOf` members (an inlined `$ref` composition), so discriminator consts and
// closed key sets declared on the referenced schema still identify the branch.
function branchProperties(schema: JsonSchemaProperty | JsonSchemaConditional): {
  properties: Record<string, JsonSchemaProperty>;
  required: Set<string>;
  closed: boolean;
} {
  const allOf = "allOf" in schema ? schema.allOf ?? [] : [];
  const members = allOf.filter((member) => member.if === undefined).map(branchProperties);
  const properties = Object.assign({}, ...members.map((member) => member.properties), schema.properties);
  const required = new Set([...(schema.required ?? []), ...members.flatMap((member) => [...member.required])]);
  const closed = schema.additionalProperties === false || schema.unevaluatedProperties === false || members.some((member) => member.closed);
  return { properties, required, closed };
}

export function seedUnionBranch(schema: JsonSchemaProperty): unknown {
  if (schema.default !== undefined) return schema.default;
  if (schema.const !== undefined) return schema.const;
  if (schema.enum?.length) return schema.enum[0];
  if (branchType(schema) === "null") return null;
  if (branchType(schema) === "object") return Object.fromEntries(Object.entries(branchProperties(schema).properties)
    .filter(([, property]) => property.const !== undefined || property.default !== undefined)
    .map(([key, property]) => [key, seedUnionBranch(property)]));
  if (schema.type === "array") return [];
  if (schema.type === "boolean") return false;
  if (schema.type === "integer" || schema.type === "number") return 0;
  return "";
}

export function matchesUnionBranch(schema: JsonSchemaProperty, value: unknown): boolean {
  if (typeof value === "string") {
    if (typeof schema.pattern === "string" && !new RegExp(schema.pattern).test(value)) return false;
    if (schema.format === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) return false;
    if (schema.format === "date-time" && (!/^\d{4}-\d{2}-\d{2}T/.test(value) || Number.isNaN(Date.parse(value)))) return false;
  }
  if (schema.const !== undefined) return schema.const === value;
  if (schema.enum) return schema.enum.includes(value);
  if (Array.isArray(schema.type)) {
    return schema.type.some((type) => matchesUnionBranch({ ...schema, type }, value));
  }
  if (schema.type === "null") return value === null;
  if (schema.type === "array") return Array.isArray(value);
  const nested = flattenBranches([schema]);
  if (nested[0] !== schema) return nested.some((branch) => matchesUnionBranch(branch, value));
  if (schema.type === "object" || (schema.type === undefined && branchType(schema) === "object")) {
    if (!isPlainObject(value)) return false;
    const { properties, required, closed } = branchProperties(schema);
    if (closed && Object.keys(value).some((key) => !Object.hasOwn(properties, key))) return false;
    // An absent discriminator holds unless the branch requires it, as in JSON
    // Schema: a step list whose exec branch alone may omit its `kind` reads a
    // kindless step as exec, while every branch that requires its kind still
    // needs it written.
    return Object.entries(properties).every(([key, prop]) =>
      prop.const === undefined || (Object.hasOwn(value, key) ? value[key] === prop.const : !required.has(key)));
  }
  if (schema.type === "integer") return typeof value === "number" && Number.isInteger(value);
  return schema.type === typeof value;
}
