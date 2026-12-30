import type { ComponentType } from "react";
import type { StaticIconComponent } from "../data/Icon";
import { UiCursorText, UiFunctionSquare } from "../icons";
import { isPlainObject } from "../lib/collections";
import { defineFormExtension, type FieldTypeRenderer, type FormExtension } from "./json-schema-form-extension-api";
import { ExpressionInput, ExpressionText, ValueSourceButton, type ValueSourceOption } from "./json-schema-form-expression-input";
import type { PostExtension, PreExtensionContext } from "./json-schema-form-runtime-types";
import type { FieldControl, JsonSchemaProperty } from "./json-schema-form-types";
import { defaultPlaceholder } from "./json-schema-form-utils";
import { flattenBranches, seedUnionBranch } from "./json-schema-form-union-model";

/** One more way to give a value, beside writing it and computing it. */
export interface ValueSource {
  id: string;
  label: string;
  icon?: StaticIconComponent;
  /** Whether a branch of the field's union is this source's. */
  owns: (branch: JsonSchemaProperty) => boolean;
  matches: (value: unknown) => boolean;
  /** What the field holds when the source is first picked. */
  seed: () => unknown;
  /** Edits the value. It draws `field.prefix`, the icon that switches away again. */
  render: FieldTypeRenderer;
}

export interface TryExpressionProps {
  field: FieldControl;
  value: string;
  onChange: (next: string) => void;
  readOnly: boolean;
  /** Whether the field only ever holds an expression. */
  always: boolean;
}

export interface ExpressionExtensionOptions {
  /** The expression language's name. */
  label?: string;
  /** The property of the union branch that holds an expression, written as `{[key]: text}`. */
  key?: string;
  /** The `format` of text fields that always hold an expression. */
  format?: string;
  sources?: ValueSource[];
  /** An example expression, shown while a field has none. */
  placeholder?: (field: FieldControl) => string;
  /** The button that tries an expression, for a host that can evaluate one. */
  TryIt?: ComponentType<TryExpressionProps>;
}

const PLAIN = "plain";
const EXPRESSION = "expression";

// What each way of giving one field's value last held. `now` is what the field
// was last given here, as text because a host may parse its document again:
// when it holds something else, the host has put another value in its place.
interface Held { now: string; values: Map<string, unknown>; refocus: boolean }

const asText = (value: unknown) => JSON.stringify(value) ?? "";
const isListItem = (path: string | undefined) => /\/\d+$/.test(path ?? "");
const IN_INPUT: FieldControl["kind"][] = ["string", "number", "enum", "lookup", "date", "textarea"];

// Whether a control draws `prefix` inside its input.
function takesPrefix(field: FieldControl): boolean {
  if (field.prefix || field.schema.format === "color" || field.lookup?.multi) return false;
  if (field.kind === "enum") return field.display === undefined || field.display === "combobox";
  return IN_INPUT.includes(field.kind) && field.schema["x-number-display"] !== "slider";
}

/**
 * Draws a field that takes a value or an expression (a union with a `{$cel}`
 * branch) as the field its value is, with an icon that switches it to the
 * expression: inside the input, or beside the label of a control without one.
 */
export function expressionExtension({ label = "CEL", key = "$cel", format = "cel", sources = [], placeholder = (field) => (field.format === format ? defaultPlaceholder(field.schema) : ""), TryIt }: ExpressionExtensionOptions = {}): FormExtension {
  const formatOf = (mode: string) => `value-source:${key}:${mode}`;

  function pre(field: FieldControl, ctx: PreExtensionContext): FieldControl {
    const declared = field.schema.oneOf ?? field.schema.anyOf;
    if (field.kind === "custom" || !declared) return field;
    const branches = flattenBranches(declared);
    const expression = branches.find((branch) => branch.properties?.[key]);
    if (!expression) return field;
    const offered = sources.filter((source) => branches.some(source.owns));
    const plain = branches.filter((branch) => branch !== expression && !offered.some((source) => source.owns(branch)));

    const value = field.value;
    const mode = offered.find((source) => source.matches(value))?.id ?? (isPlainObject(value) && key in value ? EXPRESSION : plain.length > 0 ? PLAIN : EXPRESSION);
    const options: ValueSourceOption[] = [
      ...(plain.length > 0 ? [{ id: PLAIN, label: "Plain", icon: UiCursorText }] : []),
      { id: EXPRESSION, label, icon: UiFunctionSquare },
      ...offered.map((source) => ({ id: source.id, label: source.label, ...(source.icon ? { icon: source.icon } : {}) })),
    ];

    const slot = `${formatOf("held")}:${ctx.instancePath ?? field.key}`;
    const read = () => ctx.memory?.get(slot) as Held | undefined;
    const kept = field.required || isListItem(ctx.instancePath);
    const write = (next: unknown, values: Map<string, unknown>, refocus = false) => {
      ctx.memory?.set(slot, { now: asText(next), values, refocus } satisfies Held);
      field.onChange(next);
    };
    // Saving a draft gives the field what is held for it already.
    const current = (next = value) => {
      const held = read();
      return held && (held.now === asText(value) || held.now === asText(next)) ? held.values : new Map<string, unknown>();
    };
    const seed = (id: string) => {
      if (id === EXPRESSION) return { [key]: "" };
      if (id === PLAIN) return kept ? seedUnionBranch(plain[0]!) : undefined;
      const source = offered.find((candidate) => candidate.id === id);
      if (!source) throw new Error(`Unknown value source "${id}" for field "${field.key}"`);
      return source.seed();
    };
    const pick = (id: string) => {
      if (id === mode) return;
      const values = new Map(current()).set(mode, value);
      write(values.has(id) ? values.get(id) : seed(id), values, true);
    };
    const onChange = (next: unknown) => write(mode === PLAIN && next === "" && !kept ? undefined : next, current(next));
    const takeFocus = () => {
      const held = read();
      if (!held?.refocus) return false;
      held.refocus = false;
      return true;
    };

    const { oneOf: _oneOf, anyOf: _anyOf, ...base } = field.schema;
    const only = plain.length === 1 ? plain[0]! : undefined;
    const described = field.description ?? only?.description;
    const shown = plain.length > 0
      ? ctx.resolve({ ...base, ...(only ?? { oneOf: plain }), title: field.label, ...(described ? { description: described } : {}) })
      : field;
    const inInput = plain.length === 0 || takesPrefix(shown);
    const fixed = ctx.readOnly || field.readOnly || field.disabled || options.length < 2;
    const icon = fixed ? undefined : <ValueSourceButton label={field.label || "this value"} value={mode} options={options} onPick={pick} takeFocus={takeFocus} />;
    const placed = {
      ...(icon ? (inInput ? { prefix: icon } : { labelAction: icon }) : {}),
      withValue: (draft: unknown, onDraft: (next: unknown) => void) => pre({ ...field, value: draft, onChange: onDraft }, ctx),
    };
    if (mode === PLAIN) return {
      ...shown, value, required: field.required, onChange, ...placed,
      ...(field.nullable ? { nullable: true } : {}),
      ...(field.readOnly ? { readOnly: true } : {}),
      ...(field.writeOnly ? { writeOnly: true } : {}),
      ...(field.disabled ? { disabled: true } : {}),
    };
    return { ...field, kind: "custom", format: formatOf(mode), onChange, ...placed };
  }

  const textOf = (field: FieldControl) => {
    const held = field.format === format ? field.value : isPlainObject(field.value) ? field.value[key] : undefined;
    return typeof held === "string" ? held : "";
  };
  const isExpression = (field: FieldControl) => field.kind === "custom" && (field.format === format || field.format === formatOf(EXPRESSION));

  // A preview draws a value without its control, and would show the union's object.
  const post: PostExtension = (field, nodes, ctx) => (field.readOnly && isExpression(field)
    ? { ...nodes, value: <ExpressionText id={ctx?.fieldId} value={textOf(field)} /> }
    : nodes);

  const render: FieldTypeRenderer = ({ field, onChange, fieldId, readOnly, ctx }) => {
    const always = field.format === format;
    const kept = field.required || isListItem(ctx.instancePath);
    const write = (next: string) => onChange(always ? (next === "" && !kept ? undefined : next) : { [key]: next });
    const text = textOf(field);
    return readOnly ? <ExpressionText id={fieldId} value={text} /> : (
      <ExpressionInput id={fieldId} value={text} onChange={write} invalid={field.invalid === true} prefix={field.prefix} placeholder={placeholder(field)}
        {...(TryIt ? { suffix: <TryIt field={field} value={text} onChange={write} readOnly={readOnly} always={always} /> } : {})} />
    );
  };

  return defineFormExtension({
    name: `expression:${key}`,
    pre: [pre],
    post: [post],
    formats: {
      [format]: render,
      [formatOf(EXPRESSION)]: render,
      ...Object.fromEntries(sources.map((source) => [formatOf(source.id), source.render])),
    },
  });
}
