import { type ReactNode } from "react";
import { cn } from "../lib/utils";
import { LabelIcon } from "../data/Icon";
import { withFieldDebug } from "./json-schema-form-debug";
import {
  BooleanControl,
  DateControl,
  DisplayControl,
  EnumControl,
  LinkControl,
  LookupControl,
  MarkdownControl,
  NumberControl,
  ReadOnlyValue,
  StringControl,
  TextareaControl,
} from "./json-schema-form-fields";
import {
  FieldLabel,
  FieldWrapper,
  HelpHint,
  ObjectSection,
  SectionHeading,
} from "./json-schema-form-layout";
import { ArrayControl } from "./json-schema-form-array";
import { ObjectControl, StringMapControl } from "./json-schema-form-object";
import { FieldErrorMessages, FieldErrorText } from "./json-schema-form-error-display";
import { CustomControl } from "./json-schema-form-custom-control";
import { isBuiltInFormLayout, rowLayoutEngine, type BuiltFieldRow, type LayoutEngine } from "./json-schema-form-extension-api";
import { appendInstancePath, errorsAtInstancePath } from "./json-schema-form-errors";
import type { JsonSchemaFormError } from "./json-schema-form-error-types";
import { applyPostExtensions, rootRows } from "./json-schema-form-extensions";
import { isFlatTagList, resolveControl, schemaRendersAsObject } from "./json-schema-form-resolve";
import { effectiveProperties } from "./json-schema-form-conditionals";
import { applyChangeEffects, applyListenerState } from "./json-schema-form-listeners";
import { hoistNestedFields, isHoisted } from "./json-schema-form-hoist";
import type {
  FieldArgs,
  FieldControl,
  JsonSchemaObject,
  JsonSchemaProperty,
  RenderApi,
  RenderContext,
} from "./json-schema-form-types";
import {
  fieldErrorId,
  fieldInputId,
  hasObjectItemProperties,
  rendersAsSection,
  nullableGroupClearable,
  isEmptyValue,
  normalizeColSpan,
  normalizeColumns,
  orderByClickyOrder,
  orderByPriority,
  orderByXOrder,
  orderRequiredFirst,
  seedFromSchema,
  softError,
} from "./json-schema-form-utils";
import { labelSizeClass } from "./json-schema-form-size";
import { PropertiesFieldRow, PropertyValueEditor } from "./json-schema-form-properties";
import { PropertyValuePreview } from "./json-schema-form-property-preview";
import { propertyControlSize } from "./json-schema-form-properties-size";
import { matchesFieldFilter, matchesFieldLabel } from "./json-schema-form-filter";
import { UnionControl } from "./json-schema-form-union";
import { ArrayAddMenu } from "./json-schema-form-array-add-menu";
import { exclusiveKeys, switchExclusiveKey } from "./json-schema-form-exclusive-keys";
import { ExclusiveKeySelect } from "./json-schema-form-exclusive-key-select";
import { JsonControl } from "./json-schema-form-json";
import { NullableControl } from "./json-schema-form-nullable";
import { FormObjectSection } from "./json-schema-form-section";
import { FieldClearButton } from "./field-clear-button";
import { UiText, UiCalendar, UiToggleOff, UiListNumbers, UiArray, UiCode2, UiListDashes } from "../icons";
import { FormHelp } from "./json-schema-form-help-links";
import { hasFormHelp } from "./json-schema-form-help-model";

// This module is the top of the json-schema-form graph: it imports the control
// components and dispatches into them, while container controls recurse back in
// only through ctx.render (see RenderApi). Nothing here is a React component,
// so the component modules stay Fast-Refresh-eligible and cycle-free.

// renderValueControl produces just the value node for a field, dispatching on
// its resolved kind. The RenderContext carries readOnly + the pre/post stacks so
// container controls (array/object/map) can recurse with full context.
export function renderValueControl(
  field: FieldControl,
  ctx: RenderContext,
  opts?: { clearInHeader?: boolean },
): ReactNode {
  // ctx.instancePath is the field's own path here: buildField descends into the
  // child context before rendering the value.
  const fieldId = fieldInputId(ctx.instancePath, ctx.idPrefix);
  if (field.nullable && !ctx.presentation) {
    const nonNull = { ...field, onChange: (next: unknown) => field.onChange(field.kind === "date" && next === "" ? null : next) };
    return <NullableControl field={field} fieldId={fieldId} ctx={ctx} clearInHeader={opts?.clearInHeader === true}>{renderNonNullableControl(nonNull, ctx)}</NullableControl>;
  }
  return renderNonNullableControl(field, ctx);
}

function renderNonNullableControl(field: FieldControl, ctx: RenderContext): ReactNode {
  const fieldId = fieldInputId(ctx.instancePath, ctx.idPrefix);
  if (ctx.presentation && field.kind !== "display" && field.kind !== "link") {
    return <PropertyValuePreview field={field} fieldId={fieldId} ctx={ctx} />;
  }
  // A field the schema marks `readOnly` is never editable: it shows its current
  // value as plain text, not a disabled input. (The form-level ctx.readOnly,
  // below, instead disables the real controls so the structure stays visible;
  // a table's grid is its structure, so TableArray shows its cells as values.)
  // Containers (array/object/map) still render structurally so nested read-only
  // values surface, and textarea/display/link own their non-editable rendering
  // (multi-line text / static element / hyperlink), so all of these are excluded
  // from the plain ReadOnlyValue fallback.
  if (field.readOnly && !ownsReadOnlyRendering(field.kind)) {
    return <ReadOnlyValue field={field} fieldId={fieldId} size={ctx.size} />;
  }
  const readOnly = ctx.readOnly || field.readOnly === true;
  const size = ctx.size;
  switch (field.kind) {
    case "union":
      return <UnionControl field={field} fieldId={fieldId} ctx={ctx} />;
    case "json":
      return <JsonControl field={field} fieldId={fieldId} readOnly={readOnly} />;
    case "enum":
      return <EnumControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
    case "lookup":
      return (
        <LookupControl
          field={field}
          fieldId={fieldId}
          readOnly={readOnly}
          size={size}
          {...(ctx.rootValue ? { rootValue: ctx.rootValue } : {})}
        />
      );
    case "boolean":
      return <BooleanControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
    case "number":
      return <NumberControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
    case "date":
      return <DateControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
    case "textarea":
      return <TextareaControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
    case "markdown":
      return <MarkdownControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
    case "display":
      return <DisplayControl field={field} size={size} />;
    case "link":
      return <LinkControl field={field} fieldId={fieldId} size={size} />;
    case "array":
      return <ArrayControl field={field} fieldId={fieldId} ctx={ctx} />;
    case "object":
      return <ObjectControl field={field} ctx={ctx} />;
    case "string-map":
      return <StringMapControl field={field} ctx={ctx} />;
    case "custom":
      return <CustomControl field={field} fieldId={fieldId} readOnly={readOnly} ctx={ctx} />;
    default:
      return <StringControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
  }
}

// ownsReadOnlyRendering reports whether a control renders its own non-editable
// form, so the renderer must not pre-empt it with the plain ReadOnlyValue text:
// containers recurse structurally, textarea/display/link have bespoke read-only
// output, and a custom control is handed `readOnly` to present itself.
function ownsReadOnlyRendering(kind: FieldControl["kind"]): boolean {
  return (
    kind === "array" ||
    kind === "object" ||
    kind === "string-map" ||
    kind === "textarea" ||
    kind === "markdown" ||
    kind === "display" ||
    kind === "link" ||
    kind === "custom"
  );
}

function resolveWithIcon(args: FieldArgs, ctx: RenderContext): FieldControl {
  const base = resolveControl({ ...args, extensions: ctx.extensions });
  if (ctx.showTypeIcons && base.labelIcon == null) {
    const icons = { string: UiText, textarea: UiText, markdown: UiText, date: UiCalendar, boolean: UiToggleOff, number: UiListNumbers, array: UiArray, object: UiCode2, "string-map": UiCode2, enum: UiListDashes };
    if (base.kind in icons) {
      const Glyph = icons[base.kind as keyof typeof icons];
      base.labelIcon = <Glyph />;
    }
  }
  return base;
}

function resolveField(args: FieldArgs, ctx: RenderContext) {
  const resolve = (prop: JsonSchemaProperty) => resolveWithIcon({ ...args, prop }, ctx);
  const instancePath = args.instancePath ?? appendInstancePath(ctx.instancePath, args.key);
  const base = resolve(args.prop);
  let field: FieldControl | null = base;
  let beforeDrop: FieldControl = base;
  for (const ext of ctx.pre) {
    if (!field) break;
    beforeDrop = field;
    field = ext(field, {
      key: args.key,
      prop: args.prop,
      value: args.value,
      ...(ctx.rootValue ? { rootValue: ctx.rootValue } : {}),
      ...(ctx.onRootChange ? { onRootChange: ctx.onRootChange } : {}),
      ...(args.parent ? { parent: args.parent } : {}),
      resolve,
      instancePath,
      readOnly: ctx.readOnly,
      memory: ctx.memory,
    });
  }
  return { field, beforeDrop, instancePath };
}

// buildField resolves a control, applies the pre-extensions (any returning
// null drops the field), renders the value node, then applies the
// post-extensions to the {label, value} node pair.
// `row` is set by renderFieldRow: a section row's header can then carry a
// nullable value's clear action (headerClear) in place of a bordered wrapper.
function buildField(
  args: FieldArgs,
  ctx: RenderContext,
  row?: { labelOverride?: string | undefined },
): (BuiltFieldRow & { engine: LayoutEngine | undefined }) | null {
  // `x-hidden` is a property of the schema, not of the resolved control, so no
  // extension can set or clear it — checked before anything is resolved. A
  // matching `allOf` branch that re-declares the property without the flag is
  // what reveals it; see effectiveProperties.
  // hide says whether to drop the field; in debug mode it keeps it and records
  // the first reason it would have gone.
  let hiddenReason: string | undefined;
  const hide = (reason: string) => {
    if (!ctx.debug) return true;
    hiddenReason ??= reason;
    return false;
  };
  const hiddenBy = args.prop["x-hidden-by"];
  if (args.prop["x-hidden"] && hide(hiddenBy ? `hidden by ${hiddenBy}` : "hidden by the schema (x-hidden)")) return null;
  // A const already holding its value is a fixed discriminator (the union
  // selector chose it); there is nothing to edit, so it is not shown.
  if (args.prop.const !== undefined && args.prop["x-hidden"] !== false && args.value === args.prop.const && hide("hidden: const discriminator")) return null;
  const { field: resolved, beforeDrop, instancePath } = resolveField(args, ctx);
  let field = resolved;
  // Debug mode keeps a dropped field for inspection, as its control alone: the
  // extension that dropped it may own its rendering elsewhere (a post-extension
  // drawing it beside another field), so post-extensions never see it.
  const keptForDebug = !field;
  if (!field) {
    if (hide("dropped by a form extension")) return null;
    field = beforeDrop;
  }
  // Drop read-only fields entirely when the form opts out of displaying them.
  // Checked after pre-extensions so an extension that sets/clears readOnly wins.
  if (ctx.hideReadOnlyFields && field.readOnly && hide("hidden: read-only")) return null;
  // A writeOnly value is never read back, so a view has nothing to show for it.
  if (field.writeOnly && (ctx.viewOnly || field.readOnly) && hide("hidden: write-only")) return null;
  // Same placement, same reason: an extension that supplies a value decides
  // whether the field has one.
  if (ctx.hideEmpty && isEmptyValue(field.value) && hide("hidden: empty")) return null;
  // A readOnly field's subtree is a view, like a read-only form's. Read before
  // the presentation override, which marks fields readOnly only to show text.
  const view = field.readOnly === true;
  if (ctx.presentation) field = { ...field, readOnly: true };

  const fieldId = fieldInputId(instancePath, ctx.idPrefix);
  // Resolve this field's errors before rendering its control, so the control can
  // carry aria-invalid / aria-describedby rather than leaving the error text
  // visually adjacent but programmatically unassociated. Host-supplied errors
  // and the locally-derived soft hint (e.g. "Required" on an empty required
  // field) are one validation state: either one marks the field invalid and is
  // rendered into the aria-describedby target, so a locally-invalid field is
  // never invalid only to sighted users. softError reads value/required/kind —
  // never `invalid` — so deriving it from `field` here is not circular.
  const errors = errorsAtInstancePath(ctx.errors, instancePath);
  const hint = errors.length === 0 ? softError(field) : undefined;
  const soft = ctx.deferRequired && hint?.keyword === "required" ? undefined : hint;
  const messages: JsonSchemaFormError[] =
    errors.length > 0 ? errors : soft ? [{ instancePath, ...soft }] : [];
  if (messages.length > 0) field = { ...field, invalid: true };
  // A field's own x-help-display wins over the form-level setting; both default
  // to the permanent paragraph every form renders today.
  const help = field.helpDisplay ?? ctx.layout.help ?? "inline";
  // A section's label is its header row (none for an empty title), so post
  // extensions decorate it too.
  const Heading = ctx.extensions.slots.SectionHeading ?? SectionHeading;
  // Throws for an x-layout / layout.mode no extension registered, before any
  // control renders against it.
  const engine = rowLayoutEngine({
    fieldKey: args.key,
    fieldLayout: field.layout,
    formMode: ctx.layout.mode,
    layouts: ctx.extensions.layouts,
  });
  const nestedProperty = ctx.layout.mode === "properties" && (field.kind === "object" || field.kind === "string-map");
  const editedAsProperty = ctx.layout.mode === "properties" && !nestedProperty && field.kind !== "display" && field.kind !== "link";
  // A property's editor holds the action, so that it changes the draft.
  const { labelAction: _labelAction, ...plainlyLabelled } = field;
  let label: ReactNode = rendersAsSection(field, ctx.layout.mode) ? (
    field.label === "" ? null : <Heading field={field} size={ctx.size} helpDisplay={help} />
  ) : (
    <FieldLabel field={editedAsProperty ? plainlyLabelled : field} fieldId={fieldId} size={ctx.layout.mode === "properties" ? propertyControlSize[ctx.size] : ctx.size} helpDisplay={help} />
  );
  // A field's `x-layout: inline|stack` overrides the form-level layout for its
  // own value subtree (the field's own row keeps the parent layout). "table" is
  // handled structurally inside the array/string-map controls, not here.
  const overrideMode =
    field.layout === "inline" ? "inline" : field.layout === "stack" ? "stacked" : undefined;
  // A disabled field keeps its real control (unlike readOnly's value text), and
  // containers read ctx.readOnly, so a disabled object disables its subtree.
  const valueCtx: RenderContext = {
    ...ctx,
    ...(field.disabled ? { readOnly: true } : {}),
    ...(view ? { viewOnly: true } : {}),
    ...(ctx.layout.mode === "properties" && !nestedProperty ? { size: propertyControlSize[ctx.size] } : {}),
    instancePath,
    ...(overrideMode && !nestedProperty ? { layout: { ...ctx.layout, mode: overrideMode } } : {}),
    ...(ctx.layout.mode === "properties" && field.kind === "array"
      ? { layout: { ...ctx.layout, mode: overrideMode ?? "stacked" } } : {}),
  };
  const clearInHeader =
    row !== undefined &&
    field.nullable === true &&
    !ctx.presentation &&
    rendersAsSection(field, ctx.layout.mode) &&
    (row.labelOverride ?? field.label) !== "";
  const nullField = field;
  const headerClear = clearInHeader && nullableGroupClearable(field, valueCtx.readOnly || field.readOnly === true) ? (
    <FieldClearButton clearLabel={`Clear ${field.label} to null`} onClear={() => nullField.onChange(null)} />
  ) : null;
  let value: ReactNode = renderValueControl(field, valueCtx, { clearInHeader });
  const postCtx = {
    fieldId,
    ...(ctx.rootValue ? { rootValue: ctx.rootValue } : {}),
    ...(ctx.onRootChange ? { onRootChange: ctx.onRootChange } : {}),
    instancePath,
  };
  ({ label, value } = applyPostExtensions(
    valueCtx.readOnly ? { ...field, readOnly: true } : field,
    { label, value },
    keptForDebug ? [] : ctx.post,
    postCtx,
  ));
  if (editedAsProperty) {
    // Re-resolved drafts already pass through the extensions' change handlers
    // while editing. Save commits their result without applying them twice.
    const property = field.resolveDraft ? { ...field, onChange: args.onChange } : field;
    value = <PropertyValueEditor field={property} fieldId={fieldId} ctx={valueCtx}
      renderPreview={(previewField) => {
        const drawn = drawnForValue(previewField, args, ctx);
        if (!drawn) return null;
        // Only the editor changes the value, so a preview has no switch.
        const { prefix: _prefix, ...still } = drawn;
        const shown = drawn.resolveDraft ? still : drawn;
        return applyPostExtensions(
          { ...shown, readOnly: true },
          { label, value: <PropertyValuePreview field={shown} fieldId={`${fieldId}-preview`} ctx={{ ...valueCtx, idPrefix: `${ctx.idPrefix ?? ""}-preview` }} /> },
          keptForDebug ? [] : ctx.post,
          postCtx,
        ).value;
      }}
      renderEditor={(draftField, draftCtx) => {
        const drawn = drawnForValue(draftField, { ...args, instancePath }, draftCtx);
        if (!drawn) return null;
        const container = drawn.kind === "object" || drawn.kind === "array" || drawn.kind === "string-map";
        const editorCtx: RenderContext = container && draftCtx.layout.mode === "properties" ? { ...draftCtx, layout: { ...draftCtx.layout, mode: "stacked" } } : draftCtx;
        return applyPostExtensions(
          drawn,
          { label, value: besideAction(drawn, renderValueControl(drawn, editorCtx)) },
          keptForDebug ? [] : draftCtx.post,
          { ...postCtx, ...(draftCtx.rootValue ? { rootValue: draftCtx.rootValue } : {}), ...(draftCtx.onRootChange ? { onRootChange: draftCtx.onRootChange } : {}) },
        ).value;
      }} />;
  }
  if (ctx.debug && field.kind !== "display") {
    const source = field.kind === "custom" ? ctx.extensions.formats.get(field.format ?? "")?.extension : undefined;
    const inheritColumns = field.kind === "object" && (valueCtx.layout.mode === "inline" || valueCtx.layout.mode === "properties");
    ({ label, value } = withFieldDebug({ label, value }, {
      fieldKey: args.key, instancePath, field, prop: args.prop, hiddenReason, inheritColumns, ...(source ? { source } : {}),
    }));
  }
  return { field, fieldId, label, value, headerClear, messages, help, engine };
}

// The control for a value the properties layout holds as a draft.
function drawnForValue(field: FieldControl, args: FieldArgs, ctx: RenderContext): FieldControl | null {
  if (!field.resolveDraft) return field;
  const { field: drawn } = resolveField({ ...args, value: field.value, onChange: field.onChange }, ctx);
  if (!drawn) return null;
  return {
    ...drawn,
    ...(field.invalid ? { invalid: true } : {}),
    ...(field.readOnly ? { readOnly: true } : {}),
  };
}

// What sits beside a field's label, where only its value is drawn.
function besideAction(field: FieldControl, value: ReactNode): ReactNode {
  return field.labelAction ? (
    <div className="flex min-w-0 items-start gap-1">
      <span className="inline-flex h-control-h shrink-0 items-center">{field.labelAction}</span>
      <div className="min-w-0 flex-1">{value}</div>
    </div>
  ) : value;
}

// renderFieldNodes runs the full pipeline and returns the raw {label, value}
// nodes (no FieldWrapper). Used where the caller arranges layout itself — map
// rows (value only) and scalar array items.
export function renderFieldNodes(
  args: FieldArgs,
  ctx: RenderContext,
): { label: ReactNode; value: ReactNode } | null {
  const built = buildField(args, ctx);
  if (!built) return null;
  const FieldError = ctx.extensions.slots.FieldError ?? FieldErrorText;
  const value = besideAction(built.field, built.value);
  return {
    label: built.label,
    value:
      built.messages.length > 0 ? (
        <div className="flex min-w-0 flex-col gap-0.5">
          {value}
          <FieldError id={fieldErrorId(built.fieldId)} errors={built.messages} />
        </div>
      ) : (
        value
      ),
  };
}

// renderFieldRow runs the pipeline and wraps it in a FieldWrapper with the soft
// validation hint. `labelOverride` lets a container relabel a field that has no
// natural key (e.g. array items → "Item 1").
export function renderFieldRow(
  args: FieldArgs,
  ctx: RenderContext,
  opts?: { labelOverride?: string; labelNode?: ReactNode },
): ReactNode | null {
  const buildResult = buildField(args, ctx, { labelOverride: opts?.labelOverride });
  if (!buildResult) return null;
  const { engine, ...built } = buildResult;
  const { field } = built;
  const FieldError = ctx.extensions.slots.FieldError ?? FieldErrorText;
  const Heading = ctx.extensions.slots.SectionHeading ?? SectionHeading;
  if (engine) {
    return engine.Row(opts?.labelOverride === undefined ? built : { ...built, label: opts.labelOverride }, ctx);
  }
  if (ctx.layout.mode === "properties" && field.kind !== "display") {
    return <PropertiesFieldRow {...built} label={opts?.labelOverride ?? built.label} ctx={ctx} />;
  }
  // A keyed map (an entry per constrained name) is a section like an object, so
  // its own `x-object-display: "accordion"` collapses it too; the form-wide
  // default stays an object setting.
  const accordion = field.kind === "object"
    ? (field.schema["x-object-display"] ?? ctx.objectDisplay) === "accordion"
    : field.kind === "string-map" && field.schema["x-object-display"] === "accordion";
  if (accordion && field.label !== "") {
    const path = args.instancePath ?? appendInstancePath(ctx.instancePath, field.key);
    const hasErrors = built.messages.length > 0 || ctx.errors.some(error => error.instancePath.startsWith(`${path}/`));
    return <FormObjectSection title={built.label} actions={built.headerClear} hasErrors={hasErrors}>
      {built.messages.length > 0 && <FieldError id={fieldErrorId(built.fieldId)} errors={built.messages} />}{built.value}
    </FormObjectSection>;
  }
  // Object fields — and table-laid-out arrays/string-maps — render as a flat
  // section: a header followed by their body at full width, rather than an
  // inline label + narrow value column. This keeps deep schemas (e.g. policy →
  // shape, asfile → params) readable as a single column of labelled sections,
  // and gives a `x-layout: "table"` array the full width its columns need
  // instead of cramming it into the inline value column.
  // An accordion joins this list: crammed into the 600px inline value column it
  // is unusable, and it needs the ObjectSection header to carry the array's own
  // title, required marker and help. Cards are the same shape of thing — a
  // full-width stack of item panels — so they join it too.
  if (rendersAsSection(field, ctx.layout.mode)) {
    return (
      <ObjectSection
        inline={ctx.layout.mode === "inline" && field.kind === "object" && field.layout !== "stack"}
        heading={
          opts?.labelOverride === undefined ? built.label : opts.labelOverride === "" ? null : (
            <Heading field={field} label={opts.labelOverride} size={ctx.size} helpDisplay={built.help} />
          )
        }
        actions={built.headerClear}
        actionsOwner={args.instancePath ?? appendInstancePath(ctx.instancePath, args.key)}
        size={ctx.size}
        helpDisplay={built.help}
        {...(field.collapsibleSection && field.label ? {
          collapseLabel: field.label,
          reveal: ctx.fieldFilterActive,
        } : {})}
        {...(hasFormHelp(field) ? { helper: <FormHelp field={field} /> } : {})}
      >
        {built.messages.length > 0 && (
          <FieldError
            id={fieldErrorId(built.fieldId)}
            errors={built.messages}
            className="min-w-0 break-words"
          />
        )}
        {(opts?.labelOverride ?? field.label) === "" ? besideAction(field, built.value) : built.value}
      </ObjectSection>
    );
  }
  // A display field (heading/divider/info/spacer) is the label — it carries no
  // value column, so it spans the full grid width with no inline label cell.
  if (field.kind === "display") {
    return <div className="col-span-full">{built.value}</div>;
  }
  const label = opts?.labelNode !== undefined ? opts.labelNode : opts?.labelOverride ? (
    <label data-jsf-label htmlFor={built.fieldId} className={cn("flex items-center gap-2 whitespace-nowrap font-medium", labelSizeClass[ctx.size])}>
      <LabelIcon icon={field.labelIcon} className="text-[15px] text-muted-foreground" />
      <span>{opts.labelOverride}</span>
      {field.required && <span className="text-destructive">*</span>}
      {field.badge && (
        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {field.badge}
        </span>
      )}
      {/* Without this the `?` silently disappears for relabelled rows (array
          items), taking the description with it — FieldWrapper has already
          dropped the paragraph by then. */}
      {built.help === "hover" && hasFormHelp(field) && (
        <HelpHint label={opts.labelOverride} helper={<FormHelp field={field} />} />
      )}
      {field.labelAction}
    </label>
  ) : (
    built.label
  );
  // One rendering path for both sources, so the soft hint lands in the same
  // fieldErrorId element the control's aria-describedby already points at.
  const hasMessages = built.messages.length > 0;
  const customError = ctx.extensions.slots.FieldError;
  const err =
    hasMessages && !customError ? (
      <FieldErrorMessages id={fieldErrorId(built.fieldId)} errors={built.messages} />
    ) : undefined;
  return (
    <FieldWrapper
      layout={ctx.layout}
      size={ctx.size}
      label={label}
      value={built.value}
      {...(field.colSpan === "full" ? { maxWidth: "none" } : {})}
      {...(hasFormHelp(field) && built.help !== "hover" ? { helper: <FormHelp field={field} /> } : {})}
      {...(err ? { error: err } : {})}
      {...(hasMessages && customError ? { errorElement: <FieldError id={fieldErrorId(built.fieldId)} errors={built.messages} /> } : {})}
    />
  );
}

// renderObjectFields maps an object subschema's effective properties to field
// rows. It is the recursive heart, shared by the top-level form and the nested
// ObjectControl. Edits spread immutably onto the object, carrying the value
// effects of the edited field's `x-on-change` listeners in the same commit.
export function renderObjectFields(
  schema: JsonSchemaObject,
  value: Record<string, unknown>,
  onChange: (next: Record<string, unknown>) => void,
  ctx: RenderContext,
  opts?: { hiddenKeys?: string[] },
): ReactNode[] {
  const listenerOptions = {
    root: ctx.rootValue ?? value,
    ...(ctx.expressionEvaluator ? { evaluate: ctx.expressionEvaluator } : {}),
  };
  const { properties, required } = applyListenerState(schema, value, listenerOptions);
  const { header, pair, relocated } = rootRows(ctx);
  const hidden = new Set([...(opts?.hiddenKeys ?? []), ...(relocated ?? [])]);
  // A nested object's `x-clicky-hoist` fields render in this grid instead of
  // its section; at depth > 0 this object's own hoisted fields belong to the parent.
  const hoisted = hoistNestedFields({
    properties, value, onChange, schema, listenerOptions, instancePath: ctx.instancePath,
  });
  const own = Object.entries(properties).filter(
    ([key, prop]) => !hoisted.emptied.has(key) && !(ctx.depth > 0 && isHoisted(prop)),
  );
  const parent = { schema: { ...schema, properties }, value, onChange };
  const fieldArgs = (key: string, prop: JsonSchemaProperty): FieldArgs =>
    hoisted.rows.get(key) ?? {
      key,
      prop,
      required: required.includes(key),
      value: value[key],
      onChange: (next) => onChange(applyChangeEffects(schema, { ...listenerOptions, value, key, next })),
      instancePath: appendInstancePath(ctx.instancePath, key),
      parent,
    };
  // Per-property `x-clicky-order` wins (composes across merged branches); the
  // object-level `x-order` array is the fallback; document order otherwise.
  const ordered = orderByClickyOrder(
    orderByXOrder([...own, ...Array.from(hoisted.rows, ([key, args]) => [key, args.prop] as [string, JsonSchemaProperty])], schema["x-order"]),
  );
  const sorted =
    ctx.sortMode === "required-first"
      ? orderRequiredFirst(ordered, required)
      : ctx.sortMode === "priority"
        ? orderByPriority(ordered, required, value)
        : ordered;
  // The field filter narrows every object level. A field whose own name matches
  // keeps its whole subtree; one kept only for a descendant or a value goes on
  // filtering its children, so a nested match shows without its siblings.
  const entries = ctx.fieldFilter
    ? sorted.filter(([key, prop]) => matchesFieldFilter({ key, prop, filter: ctx.fieldFilter!, value: fieldArgs(key, prop).value }))
    : sorted;
  const rowCtx = (key: string, prop: JsonSchemaProperty): RenderContext => {
    if (!ctx.fieldFilter || !matchesFieldLabel({ key, prop, filter: ctx.fieldFilter })) return ctx;
    const { fieldFilter: _matched, ...unfiltered } = ctx;
    return unfiltered;
  };
  // Object-level `x-columns` lays the fields out in a multi-column stacked grid;
  // each field spans `x-col-span` columns (object sections/table arrays span the
  // full row). Only takes effect in stacked mode — inline owns its 2-track grid.
  const columns = ctx.layout.mode !== "stacked" ? 1 : normalizeColumns(schema["x-columns"]);
  // Only the arrays the form renders: a hidden key is no row of the form, so it
  // must not push the rendered ones over the collapse threshold.
  const arrayEntries = entries.filter(([key, prop]) => prop.type === "array" && !hidden.has(key));
  const addMenu = ctx.layout.emptyArrays === "add-menu";
  // Collapsing empty arrays is the built-in layouts' arrangement; a registered
  // layout engine owns its rows, so it is handed every array row instead.
  const compactArrays = isBuiltInFormLayout(ctx.layout.mode) && ctx.layout.mode !== "properties" && arrayEntries.length > (addMenu ? 0 : 3);
  const rowDisplay = schema["x-object-display"] === "row" && ctx.layout.mode !== "properties";
  const exclusive = exclusiveKeys(schema)?.filter((key) => !hidden.has(key) && entries.some(([entry]) => entry === key));
  const exclusiveSet = new Set(exclusive);
  const exclusiveAt = exclusiveSet.size > 1 ? entries.find(([key]) => exclusiveSet.has(key))?.[0] : undefined;
  const isRevealed = (key: string) => ctx.revealedLists.paths.has(appendInstancePath(ctx.instancePath, key));
  const visiblePair = pair?.every(name => !hidden.has(name) && entries.some(([id]) => id === name)) ? pair : undefined;
  const pairedKeys = new Set(visiblePair);
  const rows = entries.flatMap(([key, prop]): ReactNode[] => {
    if (hidden.has(key)) return [];
    if (visiblePair && pairedKeys.has(key)) {
      if (key !== visiblePair[0]) return [];
      return [
        <div key={key} className="col-span-full grid min-w-0 grid-cols-1 gap-2 @md/jsf:grid-cols-2">
          {visiblePair.map(name => (
            <div key={name} className="min-w-0">
              {renderFieldRow(fieldArgs(name, properties[name]!), rowCtx(name, properties[name]!))}
            </div>
          ))}
        </div>,
      ];
    }
    if (exclusive && exclusiveAt !== undefined && exclusiveSet.has(key)) {
      if (key !== exclusiveAt) return [];
      // The keys' one row sits where the first of them is ordered, as the chosen key's control.
      const chosen = exclusive.find((candidate) => value[candidate] !== undefined) ?? exclusive[0]!;
      const chosenProp = properties[chosen]!;
      const row = renderFieldRow({ ...fieldArgs(chosen, chosenProp), required: true }, rowCtx(chosen, chosenProp), {
        labelNode: (
          <ExclusiveKeySelect
            keys={exclusive.map((candidate) => ({ key: candidate, label: properties[candidate]?.title || candidate }))}
            value={chosen}
            fieldId={fieldInputId(appendInstancePath(ctx.instancePath, chosen), ctx.idPrefix)}
            disabled={ctx.readOnly || ctx.presentation === true}
            onChange={(next) => onChange(switchExclusiveKey({ value, keys: exclusive, next }))}
          />
        ),
      });
      return row ? [<div key={`exclusive:${exclusive.join("|")}`} className="contents" data-jsf-exclusive-keys="">{row}</div>] : [];
    }
    if (rowDisplay) return renderRowCell(fieldArgs(key, prop), rowCtx(key, prop));
    if (compactArrays && prop.type === "array" && prop["x-hidden"] !== false && !isRevealed(key) && (!Array.isArray(value[key]) || value[key].length === 0)) return [];
    const row = renderFieldRow(fieldArgs(key, prop), rowCtx(key, prop));
    if (!row) return [];
    if (columns === "auto" || columns > 1) {
      const span = rendersFullWidth(prop)
        ? "full"
        : normalizeColSpan(prop["x-col-span"], columns);
      return [
        <div
          key={key}
          // Under "auto" the track count only exists at layout time, so a
          // full-width field must say `1 / -1` rather than span a number.
          style={{
            gridColumn: span === "full" ? "1 / -1" : `span ${span} / span ${span}`,
          }}
        >
          {row}
        </div>,
      ];
    }
    // `contents` keeps the keyed wrapper out of the box tree so the row's own
    // node (a subgrid FieldWrapper or a full-width ObjectSection) is a direct
    // child of the FieldsGrid and snaps to its label/value tracks.
    return [<div key={key} className="contents">{row}</div>];
  });
  if (compactArrays && !rowDisplay && !ctx.readOnly && !ctx.presentation) {
    const available = arrayEntries.filter(([key, prop]) =>
      !hidden.has(key) && prop["x-hidden"] === undefined && (!Array.isArray(value[key]) || prop.maxItems === undefined || value[key].length < prop.maxItems),
    );
    const addItem = (key: string) => {
      const prop = properties[key];
      if (!prop || prop.type !== "array") throw new Error(`cannot add item to ${key}`);
      const items = value[key];
      if (items !== undefined && !Array.isArray(items)) throw new Error(`${key} is not an array`);
      // A flat tag list takes its tags from its own control, so opening it adds nothing: seeding a
      // first item would show a blank tag. It is revealed empty instead.
      if (isFlatTagList(prop)) {
        ctx.revealedLists.reveal(appendInstancePath(ctx.instancePath, key));
        onChange({ ...value, [key]: items ?? [] });
        return;
      }
      onChange({ ...value, [key]: [...(items ?? []), seedFromSchema(prop.items ?? { type: "string" })] });
    };
    // The Add menu offers only the arrays it hid; an array with items is shown and adds inline.
    const offered = available.filter(([key]) => !isRevealed(key) && (!Array.isArray(value[key]) || value[key].length === 0));
    if (offered.length > 0) {
      // One Add menu: a plus button in the object's section header, or an Add button at the top (add-menu) or foot of its grid.
      const menu = <ArrayAddMenu key="keyed-array-add" owner={ctx.instancePath ?? ""}
        items={offered.map(([key, prop]) => ({ key, label: prop.title || key, onSelect: () => addItem(key) }))} />;
      if (addMenu) rows.unshift(menu);
      else rows.push(menu);
    }
  }
  if (header) rows.unshift(<div key="form-header" className="col-span-full min-w-0">{header}</div>);
  return rows;
}

// renderRowCell renders one field of an `x-object-display: "row"` object as a
// flex cell: the control (plus its error) with a screen-reader-only label, so
// the fields read as one compact control under the object's own label.
function renderRowCell(args: FieldArgs, ctx: RenderContext): ReactNode[] {
  const nodes = renderFieldNodes(args, ctx);
  if (!nodes) return [];
  const label = args.prop.title || args.key;
  const instancePath = args.instancePath ?? appendInstancePath(ctx.instancePath, args.key);
  return [
    <div key={args.key} data-jsf-row-cell={args.key} title={label} className="min-w-0 flex-1 basis-0">
      <label htmlFor={fieldInputId(instancePath, ctx.idPrefix)} className="sr-only">
        {label}
        {args.required ? " (required)" : ""}
      </label>
      {nodes.value}
    </div>,
  ];
}

// rendersFullWidth reports whether a property renders as a full-width block
// (a structured object → ObjectSection, or an `x-layout: "table"` array/map) so
// a multi-column grid gives it the whole row instead of a single column.
function rendersFullWidth(prop: JsonSchemaProperty): boolean {
  const fixedProperties = effectiveProperties(prop as JsonSchemaObject, {}).properties;
  if (schemaRendersAsObject(prop) && (prop.properties !== undefined || Object.keys(fixedProperties).length > 0)) {
    return true;
  }
  // An object-item array is a summary-row list (or cards) unless it opts out,
  // and each of those renderers owns the row — mirrors ArrayControl's own
  // branching, which decides the same thing from the resolved FieldControl.
  if (hasObjectItemProperties(prop.items) && prop["x-array-display"] !== "stacked") {
    return true;
  }
  return prop["x-layout"] === "table";
}

// renderApi is the RenderContext injection bundle: the root form stores it on
// the context so container controls can recurse without importing this module.
export const renderApi: RenderApi = {
  renderFieldNodes,
  renderFieldRow,
  renderObjectFields,
};
