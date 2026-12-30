import type { ReactNode } from "react";
import type {
  FieldInstancePath,
  FormErrorContext,
  FormErrorProps,
} from "./json-schema-form-error-types";
import type { FormSize } from "./json-schema-form-size";
import type { SortMode, LayoutMode } from "./json-schema-form-preferences";
import type { FormExtension, FormExtensionSource, ResolvedFormExtensions } from "./json-schema-form-extension-api";
import type {
  FieldControl,
  FieldOption,
  JsonSchemaProperty,
  JsonSchemaObject,
  HelpDisplay,
} from "./json-schema-form-types";

// LookupDescriptor is the `x-clicky-lookup` schema extension on a form field: it
// turns a string property into an async entity-reference picker. The form fetches
// options from another entity's list endpoint (the `__lookup` convention) and
// renders a searchable dropdown. Generic — any entity reference can use it.
export interface LookupDescriptor {
  // Entity list path that serves the lookup (e.g. "/api/v1/connection").
  url: string;
  // Filter key sent as `__lookup_filter`; the lookup response keys its options
  // (and the committed value) under it.
  filter: string;
  // Query-string key for the search term. Informational — the client issues the
  // standard `__lookup_q`. Defaults to "__lookup_q".
  searchParam?: string;
  // Whether multiple values may be selected. Single-select also allows free-form
  // entry (so a typed value outside the option set still commits).
  multi?: boolean;
  // Optional scoping: derive an extra query param from a sibling form field so the
  // lookup is filtered by it (e.g. a connection picker scoped to the provider type).
  scope?: LookupScope;
  // Optional hierarchy: renders the options as a browsable tree instead of a flat
  // list, splitting each option's label on any character in `delimiters` (e.g.
  // "./" turns "jms.incoming" into jms › incoming). Purely presentational — the
  // committed value is still the option's value, unsplit.
  hierarchy?: LookupHierarchy;
}

// LookupHierarchy declares how an option label encodes a hierarchy, so the
// picker can browse it rather than scroll a long flat list.
export interface LookupHierarchy {
  // Characters that separate one level from the next. Every other character is
  // an ordinary label character — declaring "." leaves "remote-debugger" whole.
  delimiters: string;
}

// LookupScope derives an extra query param for a lookup from a sibling field, so
// the option set is filtered by another part of the form's value.
export interface LookupScope {
  // Query-string key to send (e.g. "types").
  param: string;
  // Dotted path into the form's root value (e.g. "provider.type").
  from: string;
  // Maps the source value to the emitted value(s) (e.g. "sql" → [postgres, ...]).
  // When absent the source value is sent verbatim.
  map?: Record<string, string[]>;
  // Joins mapped values into the param (default ",").
  join?: string;
}

// LookupFetcher resolves the options for an `x-clicky-lookup` field. The host
// wires it (typically from the operations api client's lookup endpoint), so the
// form stays decoupled from any specific RPC client. `rootValue` lets the fetcher
// scope the lookup by sibling fields (see LookupScope).
export type LookupFetcher = (args: {
  descriptor: LookupDescriptor;
  query: string;
  rootValue?: Record<string, unknown>;
}) => Promise<FieldOption[]>;

// ExpressionEvaluator runs an `x-on-change` listener's `when.expr`. The form
// ships no expression language: the host plugs one in (a client-side CEL, a
// hand-rolled matcher, …). It is synchronous because listener state is derived
// during render. `value` is the source field's value, `self` the object that
// holds it, `root` the form's top-level value. It must return a boolean.
export type ExpressionEvaluator = (args: {
  expr: string;
  key: string;
  value: unknown;
  self: Record<string, unknown>;
  root: Record<string, unknown>;
}) => boolean;

// PreExtension transforms a resolved control before it renders, or returns null
// to drop the field. Composed in array order; each sees the prior's output.
// `ctx.rootValue` is the form's top-level value (the same object at every depth),
// so a widget can read sibling fields (e.g. a selected namespace) to scope itself.
// FieldParent is the object a field belongs to: what an extension reads and
// writes when a field's control also edits a sibling of it.
export interface FieldParent {
  schema: JsonSchemaObject;
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}

export interface PreExtensionContext {
  key: string;
  prop: JsonSchemaProperty;
  value: unknown;
  rootValue?: Record<string, unknown>;
  onRootChange?: (next: Record<string, unknown>) => void;
  /** The object holding the field, when the field is one of an object's properties. */
  parent?: FieldParent;
  /** The control the form would draw for this field if it had another schema. */
  resolve: (prop: JsonSchemaProperty) => FieldControl;
  /** RFC 6901 pointer to the field; unset for a table column, which names no single value. */
  instancePath?: string;
  /** Whether the form, or the object holding the field, takes no edits. */
  readOnly?: boolean;
  /** The extensions' own notes, kept for as long as the form is mounted. Written in event handlers only. */
  memory?: Map<string, unknown>;
}

export type PreExtension = (
  field: FieldControl,
  ctx: PreExtensionContext,
) => FieldControl | null;

// PostExtension wraps the rendered label/value nodes (e.g. add a button beside
// the value, or helper text under the label). Composed in array order. The
// optional third arg carries `rootValue` (the form's top-level value) so a
// replacement widget can read sibling fields without global state.
export interface PostExtensionContext {
  /** Input id shared with the field label, for replacement controls. */
  fieldId?: string;
  rootValue?: Record<string, unknown>;
  onRootChange?: (next: Record<string, unknown>) => void;
  /**
   * RFC 6901 pointer to the field being rendered, e.g. `/columns/3/jsonpath`.
   *
   * With `rootValue` and `onRootChange` it is what lets an extension write a
   * *sibling* of its own field — a control whose value only means something
   * paired with another one has to be able to set both, rather than rendering
   * an instruction telling the author to go and finish the job by hand.
   */
  instancePath?: string;
}

export type PostExtension = (
  field: FieldControl,
  nodes: { label: ReactNode; value: ReactNode },
  ctx?: PostExtensionContext,
) => { label: ReactNode; value: ReactNode };

// FieldArgs is the raw input for rendering one field: the property key/schema,
// whether it is required, and the current value + committer.
export interface FieldArgs extends FieldInstancePath {
  key: string;
  prop: JsonSchemaProperty;
  required: boolean;
  value: unknown;
  onChange: (next: unknown) => void;
  parent?: FieldParent;
}

// RenderApi is the recursive render pipeline, injected into RenderContext so
// container controls (array/object/map) can descend without importing the
// renderer module — keeping the module graph one-directional (controls never
// import the renderer), which Vite HMR needs to hot-apply edits instead of
// falling back to full page reloads.
export interface RenderApi {
  renderFieldNodes(
    args: FieldArgs,
    ctx: RenderContext,
  ): { label: ReactNode; value: ReactNode } | null;
  renderFieldRow(
    args: FieldArgs,
    ctx: RenderContext,
    opts?: { labelOverride?: string },
  ): ReactNode | null;
  renderObjectFields(
    schema: JsonSchemaObject,
    value: Record<string, unknown>,
    onChange: (next: Record<string, unknown>) => void,
    ctx: RenderContext,
    opts?: { hiddenKeys?: string[] },
  ): ReactNode[];
}

// RenderContext carries everything the recursive renderer needs to descend into
// array items and object/map values: readOnly/inline layout, the consumer's
// pre/post extension stacks (so they apply at EVERY depth, not just the top
// level), and the current depth (for keys/labels).
export interface RenderContext extends FormErrorContext {
  showTypeIcons?: boolean;
  objectDisplay?: "flat" | "accordion";
  readOnly: boolean;
  // This subtree is a view: set by the form-level `readOnly` prop and by any
  // readOnly field (a read-only object, array or map) for its descendants.
  // Unlike `readOnly`, a disabled container (`x-disabled`) does not set it: a
  // disabled subtree is still an input. Drives writeOnly omission and makes a
  // table show its cells as values.
  viewOnly: boolean;
  /** Render value content only, including descendants of a properties preview. */
  presentation?: boolean;
  // Drop fields whose resolved control is read-only (schema `readOnly: true`)
  // instead of rendering them as value displays. Applies at every depth.
  hideReadOnlyFields: boolean;
  // Drop fields whose value is empty; see JsonSchemaFormProps.hideEmpty.
  hideEmpty: boolean;
  // Say nothing about blank required fields; see JsonSchemaFormProps.deferRequired.
  deferRequired?: boolean;
  // Commit a properties-layout edit on blur instead of parking it behind a
  // tick/cross; see JsonSchemaFormProps.autoSave.
  autoSave: boolean;
  // Instance paths of empty flat tag lists opened from an Add menu. A tag list
  // has no first item to seed, so an empty one stays visible only while its path
  // is here.
  revealedLists: { paths: ReadonlySet<string>; reveal: (path: string) => void };
  // See PreExtensionContext.memory.
  memory: Map<string, unknown>;
  // Resolved form layout (mode + inline width caps); see FormLayout.
  layout: FormLayout;
  // Form-wide size token scaling inputs and labels; see FormSize.
  size: FormSize;
  // Optional namespace for generated input ids, so multiple forms on one page
  // don't collide on duplicate ids (which would break label/input focus).
  idPrefix?: string;
  // sortMode reorders each object level: "schema" keeps schema/x-order order,
  // "required-first" floats required fields up, "priority" floats required AND
  // non-empty fields up (see SortMode and JsonSchemaFormProps.requiredFirst).
  sortMode: SortMode;
  // Substring used to narrow the current subtree. A matching field label clears
  // it for that field's descendants so the whole subtree is visible.
  fieldFilter?: string;
  // Remains true inside matching subtrees so visible sections stay expanded.
  fieldFilterActive: boolean;
  // debug renders the fields the form would hide, marked with why, and gives
  // every field a hover card saying where it comes from (the menu's Debug).
  debug?: boolean;
  // The merged hook stacks: the `pre`/`post` props first, then each form
  // extension's, so they apply at every depth in one order.
  pre: PreExtension[];
  post: PostExtension[];
  // The form's merged extension registry: custom formats, lookup handlers,
  // layout engines and slot replacements. See FormExtension.
  extensions: ResolvedFormExtensions;
  // The form's top-level value, threaded unchanged through every depth so a
  // widget can read sibling fields (e.g. a selected namespace).
  rootValue?: Record<string, unknown>;
  // Commits a replacement top-level value. Consumer extensions use this to
  // atomically update sibling fields from a composite editor.
  onRootChange?: (next: Record<string, unknown>) => void;
  // Evaluates `x-on-change` `when.expr`; see JsonSchemaFormProps.expressionEvaluator.
  expressionEvaluator?: ExpressionEvaluator;
  depth: number;
  // The recursion entry points (see RenderApi).
  render: RenderApi;
}

// FormLayout describes how a form arranges each field's label and value. It is
// resolved once at the top level and threaded through every depth via
// RenderContext, so width caps apply uniformly to nested objects and array items.
export interface FormLayout {
  /** "properties" = click-to-edit table; "inline" = label/value; "stacked" = label above value. */
  mode: LayoutMode;
  /**
   * Inline only: the label column shrinks to fit its widest label and is capped
   * at this width, truncating longer labels with an ellipsis. Default "40ch".
   */
  labelMaxWidth?: string;
  /**
   * Inline only: a fixed label column width, replacing the shrink-to-fit
   * column, for a form whose rows must line up with label/value rows the host
   * renders outside it. Longer labels truncate.
   */
  labelWidth?: string;
  /**
   * Max width of the value column (inline) or the whole label+value stack
   * (stacked), as a CSS length. Default "600px". Keeps controls readable on
   * wide viewports instead of stretching edge to edge.
   */
  valueMaxWidth?: string;
  /**
   * How every field's description is presented. "inline" (default) keeps
   * today's paragraph under the control; "hover" moves it behind a `?` beside
   * the label, which costs no vertical space. A field's own `x-help-display`
   * wins over this.
   */
  help?: HelpDisplay;
  /**
   * "add-menu" hides every empty array of an object (the form and each nested
   * section) and offers them from one "Add" menu at the top of that object;
   * choosing one adds its first item, after which the array adds inline.
   * Without it, only an object with more than three arrays collapses its empty
   * ones, into an "Add item…" picker below its fields.
   */
  emptyArrays?: "add-menu";
}
export interface JsonSchemaFormProps extends FormErrorProps {
  /** Infer label icons from standard schema types and formats. Explicit icons win. */
  showTypeIcons?: boolean;
  /** Presentation of nested objects; the document root remains open. */
  objectDisplay?: "flat" | "accordion";
  schema: JsonSchemaObject;
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  /** Full document exposed to extensions when this form edits a projection. */
  rootValue?: Record<string, unknown>;
  /** Atomically replaces the full extension root. Required by sibling edits. */
  onRootChange?: (next: Record<string, unknown>) => void;
  /** RFC 6901 path where this projected form is mounted in its full document. */
  instancePath?: string;
  readOnly?: boolean;
  /**
   * Shorthand for `layout: { mode: "inline" }` (2-column label/value); stacked
   * when false (default). Ignored when `layout` is provided.
   */
  inline?: boolean;
  /**
   * Form-level layout. Takes precedence over `inline`. Inline mode shrinks the
   * label column to fit (capped/truncated at 40ch) and caps the value column at
   * 600px. Properties mode renders a table with indented nested labels and
   * click-to-edit values. The inline check saves the edit; cancel discards it.
   * Leaving the field parks the edit instead — the row shows the pending value
   * with the check and cancel still offered. See `autoSave` to commit instead.
   */
  layout?: FormLayout;
  /**
   * Scales every input and label form-wide. One of "xs" | "sm" | "md" | "lg" |
   * "xl"; defaults to "md" (the original fixed sizing). Applies at every depth.
   */
  size?: FormSize;
  /**
   * Namespaces generated input/label ids (`jsf-<idPrefix>-<key>`). Set this when
   * more than one form renders on the same page so their ids don't collide,
   * which would otherwise break label/input focus association.
   */
  idPrefix?: string;
  /**
   * Omit fields whose schema declares `readOnly: true` entirely, instead of
   * rendering them as read-only value displays. Applies at every depth.
   */
  hideReadOnlyFields?: boolean;
  /**
   * Omit fields the value says nothing about, at every depth. For a record that
   * is finished being edited — an audit view of a submitted form — the blanks
   * are noise: they say only that a field existed, and a schema wide enough to
   * describe many records can leave far more blank than filled.
   *
   * Empty means `undefined`, `null`, `""`, `[]` or `{}`. `false` and `0` are
   * answers and always render. An object whose fields are all empty is itself
   * empty and goes with them.
   *
   * For an editable form this is usually wrong: there, a blank field is the
   * question.
   */
  hideEmpty?: boolean;
  /**
   * Leave a blank required field unremarked beyond its asterisk. For a form
   * nobody has edited yet: a field still to be filled in is not a mistake.
   */
  deferRequired?: boolean;
  /**
   * Drop the properties layout's per-field confirm step: leaving a field or
   * pressing Enter commits it through `onChange`, and no check/cancel pair is
   * rendered. Escape still reverts to the saved value.
   *
   * Use it when the form already sits behind a save of its own, so confirming
   * each field twice buys nothing. Left off, an edit that loses focus is parked
   * on the row — shown, unsaved, and waiting for the check.
   *
   * Only the `properties` layout has a draft to commit; `stacked` and `inline`
   * send every keystroke straight to `onChange`, so this does nothing there.
   */
  autoSave?: boolean;
  /** Property keys to omit from rendering. */
  hiddenKeys?: string[];
  /**
   * Render required fields before optional ones at every object level. The sort
   * is stable: required keys keep their relative order, then optional keys keep
   * theirs. Defaults to false (schema property order is preserved).
   */
  requiredFirst?: boolean;
  title?: string;
  pre?: PreExtension[];
  post?: PostExtension[];
  /**
   * Form extensions: bundles of pre/post hooks, custom field types (keyed by
   * schema `format`), lookup handlers (keyed by `x-clicky-lookup.url`), layout
   * engines (keyed by `layout.mode` / `x-layout`) and slot replacements. Their
   * hooks run after the `pre`/`post` props. Registering a built-in name or the
   * same name from two extensions throws.
   */
  extensions?: FormExtension[];
  /**
   * Opts into the extensions the schema declares in its root
   * `x-clicky-extensions`: the form loads each source through this function once
   * per distinct list of declared sources, shows `Loading` meanwhile, and merges
   * the results after `extensions`. A schema that declares sources with no loader
   * throws; a rejected load is rethrown during render.
   */
  extensionLoader?: (source: FormExtensionSource, index: number) => Promise<FormExtension>;
  /**
   * Resolves options for `x-clicky-lookup` fields (async entity-reference
   * pickers). When set, the form provides it to its lookup controls via context.
   * Hosts typically build it from the operations api client's lookup endpoint.
   */
  lookupFetcher?: LookupFetcher;
  /**
   * Where the commons-db connections service is mounted (e.g. `/api/v1`). When
   * set, a `format: "connection"` lookup ends with a "New {type} connection…"
   * footer that opens the create dialog against it and selects the result. The
   * create dialog needs a react-query QueryClientProvider from the host. Left
   * unset, the picker offers only what the lookup returns.
   */
  connectionApiBase?: string;
  /**
   * Evaluates the `when.expr` of `x-on-change` listeners. The form has no
   * built-in expression language; a schema that uses `expr` without this prop
   * fails loudly instead of guessing.
   */
  expressionEvaluator?: ExpressionEvaluator;
  /**
   * Show the top-right three-dot display-options menu (size, layout, and sort).
   * Defaults to true. The menu controls only this form's appearance — never
   * global page density or field values. When false the form renders exactly as
   * before and performs no preference reads/writes.
   */
  showPreferencesMenu?: boolean;
  /**
   * Show a persistent name/value filter above the form. Defaults to true for
   * properties layout when display options are enabled, false otherwise.
   * Matching nested content keeps its top-level group intact. Password values
   * are excluded. Filtering never modifies the submitted values.
   */
  showFilter?: boolean;
  /**
   * Persist menu selections to localStorage so they survive remounts. Defaults
   * to true. When false the menu still adjusts the current instance, but nothing
   * is read from or written to localStorage.
   */
  persistPreferences?: boolean;
  /**
   * localStorage key the display preferences are stored under. Defaults to a
   * shared key, so by default every form shares one set of preferences; pass a
   * distinct key to isolate a screen or form.
   */
  preferencesStorageKey?: string;
  /**
   * Whether JSON Schema `default` keywords are materialized into the form value.
   * Defaults to true: for a form that authors a new document, a default is part
   * of the value (a defaulted discriminator selects its if/then branch), so the
   * form commits it through onChange on first render.
   *
   * Set false when `value` is a source-of-truth document the form only edits —
   * a YAML file, a saved record — where committing defaults the file never wrote
   * silently rewrites it. Defaults are then neither rendered nor committed: the
   * form shows exactly what the document holds.
   */
  applyDefaults?: boolean;
}

/**
 * The serializable subset of JsonSchemaFormProps: everything except the schema
 * and value (passed separately) and the function-valued props. A host that cannot
 * pass functions to the form — one rendering it inside a sandboxed frame — sends
 * these; form extensions supply the function-valued parts from the inside.
 */
export type FormDataProps = Omit<
  JsonSchemaFormProps,
  | "schema"
  | "value"
  | "onChange"
  | "pre"
  | "post"
  | "extensions"
  | "extensionLoader"
  | "lookupFetcher"
  | "expressionEvaluator"
  | "onRootChange"
>;
