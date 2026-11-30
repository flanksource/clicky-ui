import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils";
import { formatDateTimeRelative } from "../data/cells/timestamp-format";
import { Combobox } from "./Combobox";
import { DateField } from "./DateField";
import { DateMathControl } from "./json-schema-form-date-math";
import { ColorSwatch } from "./json-schema-form-color";
import { InputField } from "./InputField";
import { Switch } from "./Switch";
import { ClearableFieldGroup } from "./clearable-field-group";
import { NumberStepperControl } from "./json-schema-form-number-stepper";
import { RadioGroupControl, SegmentedEnumControl } from "./json-schema-form-enum-choice";
import { GridControl } from "./json-schema-form-grid";
import { ConnectionLookupControl } from "./json-schema-form-connection";
import { LookupTreeControl } from "./json-schema-form-lookup-tree";
import { fieldOptionToComboboxOption } from "./lookup-option-view";
import { TagsComboboxControl } from "./json-schema-form-tags-combobox";
import { resolveLookupScope, useLookupFetcher } from "./form-lookup-context";
import type { FieldControl, FieldOption } from "./json-schema-form-types";
import {
  comboboxAriaProps,
  defaultPlaceholder,
  fieldAriaProps,
  inputClass,
  toText,
  withSyntheticValue,
} from "./json-schema-form-utils";
import {
  controlHeightClass,
  labelSizeClass,
  type FormSize,
} from "./json-schema-form-size";

const LazyMdxEditorField = lazy(async () => {
  const mod = await import("./MdxEditorField");
  return { default: mod.MdxEditorField };
});

// ReadOnlyValue renders a `readOnly` field's current value as static text — no
// input, no border, just the value (date/date-time formatted human-readably).
// An empty value shows an em-dash. Carries the same id + data-jsf-input as the
// editable controls so layout and queries stay uniform.
export function ReadOnlyValue({ field, fieldId, size }: { field: FieldControl; fieldId: string; size: FormSize }) {
  const text = toText(field.value);
  const secret = field.schema.format === "password";
  const display = secret && text ? "••••••••" : field.kind === "date" && text ? formatDateTimeRelative(text) : text;
  return (
    <span
      id={fieldId}
      data-jsf-input
      data-jsf-readonly
      className={cn("flex items-center text-foreground", controlHeightClass[size], labelSizeClass[size])}
      title={secret ? undefined : text || undefined}
    >
      {display || <span className="text-muted-foreground">—</span>}
    </span>
  );
}

export function StringControl({
  field,
  fieldId,
  readOnly,
  size,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
}) {
  // format:"color" prefixes the text input with a native color picker bound to the
  // same value; a consumer-set `prefix` wins if both are present.
  const prefix =
    field.prefix ??
    (field.schema.format === "color" ? (
      <ColorSwatch label={field.label} value={toText(field.value)} disabled={readOnly} onPick={field.onChange} />
    ) : undefined);
  return (
      <InputField
        prefix={prefix}
        suffix={field.suffix}
        clearable={field.nullable === true}
        clearLabel={`Clear ${field.label} to null`}
        onClear={() => field.onChange(null)}
        id={fieldId}
        // format:"password" masks secret material (API keys, client secrets);
        // autoComplete new-password stops browsers from offering saved logins.
        type={field.schema.format === "password" ? "password" : "text"}
        autoComplete={field.schema.format === "password" ? "new-password" : undefined}
        data-jsf-input
        {...fieldAriaProps(field, fieldId)}
        className={controlHeightClass[size]}
        inputClassName={cn(labelSizeClass[size], field.inputClassName)}
        value={toText(field.value)}
        disabled={readOnly}
        placeholder={defaultPlaceholder(field.schema)}
        onChange={(value) => field.onChange(value)}
      />
  );
}

export function NumberControl({
  field,
  fieldId,
  readOnly,
  size,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
}) {
  // A bounded number can opt into a single-thumb progress slider.
  if (field.schema["x-number-display"] === "slider" && typeof field.schema.maximum === "number") {
    return <NumberSliderControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
  }
  if (field.schema["x-number-display"] === "stepper") {
    return <NumberStepperControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
  }
  // Default type="text" (not number) so non-numeric values a consumer permits —
  // e.g. template tokens — are not silently dropped by the browser. A schema that
  // declares `multipleOf` opts into a real `<input type="number">` (native step,
  // spin buttons, min/max), matching a hand-built numeric field.
  const coerce = field.coerceNumber !== false;
  const step = typeof field.schema.multipleOf === "number" ? field.schema.multipleOf : undefined;
  const native = step !== undefined && !(field.allowCustomValue && typeof field.value === "string" && field.value.includes("{{"));
  // A static unit (e.g. "%") rides the right edge of the input as a display-only
  // suffix; a consumer-set `suffix` (e.g. an insert-snippet button) wins if both
  // are present (number insert triggers mount on the left as `prefix`).
  const suffix = field.suffix ?? (field.unit ? (
    <span className="pointer-events-none select-none text-muted-foreground">{field.unit}</span>
  ) : undefined);
  return (
      <InputField
        prefix={field.prefix}
        suffix={suffix}
        clearable={field.nullable === true}
        clearLabel={`Clear ${field.label} to null`}
        onClear={() => field.onChange(null)}
        id={fieldId}
        type={native ? "number" : "text"}
        inputMode="decimal"
        {...(native
          ? {
              step,
              ...(typeof field.schema.minimum === "number" ? { min: field.schema.minimum } : {}),
              ...(typeof field.schema.maximum === "number" ? { max: field.schema.maximum } : {}),
            }
          : {})}
        data-jsf-input
        {...fieldAriaProps(field, fieldId)}
        className={controlHeightClass[size]}
        inputClassName={cn(labelSizeClass[size], field.inputClassName)}
        value={toText(field.value)}
        disabled={readOnly}
        placeholder={defaultPlaceholder(field.schema)}
        onChange={(raw) => {
          // Coerce mid-typing ONLY when the parse round-trips to the same text
          // (e.g. "100", "33.5") — so an in-progress decimal like "33." or a
          // trailing-zero "33.30" keeps its raw text instead of collapsing to a
          // number and stranding the caret. Non-numeric tokens fall through to
          // the raw string. Blur finalizes any still-uncoerced numeric text.
          if (coerce && raw.trim() !== "" && String(Number(raw)) === raw.trim()) {
            field.onChange(Number(raw));
          } else {
            field.onChange(raw);
          }
        }}
        onBlur={(e) => {
          const raw = e.target.value;
          if (coerce && raw.trim() !== "" && Number.isFinite(Number(raw))) {
            field.onChange(Number(raw));
          }
        }}
      />
  );
}

// A single-thumb range input styled with a progress-filled track. The input sits
// above the track/fill divs; only its thumb is painted.
const SLIDER_INPUT_CLASS =
  "absolute inset-0 h-6 w-full cursor-pointer appearance-none bg-transparent focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:-mt-[5px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-background/80 [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:shadow-sm [&::-moz-range-track]:h-1 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-transparent [&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-primary [&::-moz-range-thumb]:shadow-sm";

// NumberSliderControl renders a bounded number (`x-number-display: "slider"`) as
// a single-thumb slider whose fill grows with the value, with the live value
// shown to the right.
export function NumberSliderControl({
  field,
  fieldId,
  readOnly,
  size,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
}) {
  const min = typeof field.schema.minimum === "number" ? field.schema.minimum : 0;
  const max = typeof field.schema.maximum === "number" ? field.schema.maximum : 100;
  const step = typeof field.schema.multipleOf === "number" ? field.schema.multipleOf : 1;
  const raw = typeof field.value === "number" ? field.value : Number(toText(field.value));
  const hasValue = Number.isFinite(raw);
  const value = hasValue ? Math.min(max, Math.max(min, raw)) : min;
  const percent = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <ClearableFieldGroup clearable={field.nullable === true && !readOnly && field.value != null} clearLabel={`Clear ${field.label} to null`} onClear={() => field.onChange(null)}>
    <div className="flex items-center gap-3">
      <div className="relative h-6 min-w-0 flex-1">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-border" />
        <div
          className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary/70"
          style={{ width: `${percent}%` }}
        />
        <input
          id={fieldId}
          data-jsf-input
          type="range"
          aria-label={field.label}
          {...fieldAriaProps(field, fieldId)}
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={readOnly}
          className={cn(SLIDER_INPUT_CLASS, field.inputClassName)}
          onChange={(event) => field.onChange(Number(event.target.value))}
        />
      </div>
      <span className={cn("w-16 shrink-0 text-right tabular-nums", labelSizeClass[size])}>
        {hasValue ? value.toLocaleString() : "—"}
      </span>
    </div>
    </ClearableFieldGroup>
  );
}

// DateControl edits a `format: date`/`date-time` string. Read-only, it shows the
// human-readable absolute + relative form (e.g. "Apr 15, 2026, 12:00 PM (2h
// ago)"); editable, a DateField in the schema's date or datetime mode. The raw
// string is committed unchanged so a
// consumer-permitted template token in the field is preserved.
export function DateControl({
  field,
  fieldId,
  readOnly,
  size,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
}) {
  const text = toText(field.value);
  if (!readOnly && field.allowCustomValue && text.includes("{{")) {
    return <StringControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
  }
  if (readOnly) {
    return (
      <div
        id={fieldId}
        data-jsf-input
        className={cn("flex items-center text-foreground", controlHeightClass[size], labelSizeClass[size])}
        title={text || undefined}
      >
        {text ? formatDateTimeRelative(text) : <span className="text-muted-foreground">—</span>}
      </div>
    );
  }
  const input = (
    <DateField
      clearable={field.nullable === true}
      clearLabel={`Clear ${field.label} to null`}
      onClear={() => field.onChange(null)}
      disabled={readOnly}
      mode={field.dateFormat === "date" ? "date" : "datetime"}
      id={fieldId}
      aria-label={field.label}
      data-jsf-input
      {...fieldAriaProps(field, fieldId)}
      inputClassName={cn(inputClass(size), field.prefix && "pl-8", field.suffix ? "pr-14" : "pr-8")}
      value={text}
      onChange={(next) => field.onChange(next)}
      placeholder={defaultPlaceholder(field.schema)}
      prefix={field.prefix}
      suffix={field.suffix}
    />
  );
  if (field.dateFormat !== "date-math") return input;
  return (
    <DateMathControl label={field.label} value={text} readOnly={readOnly} onChange={(next) => field.onChange(next)}>
      {input}
    </DateMathControl>
  );
}

export function BooleanControl({
  field,
  fieldId,
  readOnly,
  size,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
}) {
  // Only render a switch when the value is genuinely boolean (or unset).
  // A non-boolean value (e.g. a token a consumer left in place) renders as text
  // so it is preserved and editable.
  if (typeof field.value === "boolean" || field.value === undefined || field.value === null) {
    return (
      <div className={cn("flex items-center gap-1", controlHeightClass[size])}>
        {field.prefix}
        <Switch
          id={fieldId}
          data-jsf-input
          {...fieldAriaProps(field, fieldId)}
          checked={field.value === true}
          disabled={readOnly}
          onChange={field.onChange}
        />
      </div>
    );
  }
  return <StringControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
}

export function EnumControl({
  field,
  fieldId,
  readOnly,
  size,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
}) {
  const value = toText(field.value);
  const options = withSyntheticValue(field.options ?? [], value);
  if (field.display === "grid") {
    return <ClearableFieldGroup clearable={field.nullable === true && !readOnly && field.value != null} clearLabel={`Clear ${field.label} to null`} onClear={() => field.onChange(null)}><GridControl field={field} fieldId={fieldId} readOnly={readOnly} size={size} /></ClearableFieldGroup>;
  }
  if (field.display === "radio") {
    return (
      <ClearableFieldGroup clearable={field.nullable === true && !readOnly && field.value != null} clearLabel={`Clear ${field.label} to null`} onClear={() => field.onChange(null)}><RadioGroupControl field={field} fieldId={fieldId} readOnly={readOnly} options={options} value={value} size={size} /></ClearableFieldGroup>
    );
  }
  if (field.display === "segmented") {
    return (
      <ClearableFieldGroup clearable={field.nullable === true && !readOnly && field.value != null} clearLabel={`Clear ${field.label} to null`} onClear={() => field.onChange(null)}><SegmentedEnumControl field={field} fieldId={fieldId} readOnly={readOnly} options={options} value={value} size={size} /></ClearableFieldGroup>
    );
  }
  return (
    <Combobox
      id={fieldId}
      options={options}
      value={value}
      disabled={readOnly}
      size={size}
      allowCustomValue={field.allowCustomValue ?? false}
      {...(field.nullable ? { clearable: true } : {})}
      clearLabel={`Clear ${field.label} to null`}
      {...(field.nullable ? { onClear: () => field.onChange(null) } : {})}
      onChange={(v) => field.onChange(v)}
      prefix={field.prefix}
      suffix={field.suffix}
      {...comboboxAriaProps(field, fieldId)}
      {...(field.inputClassName ? { className: field.inputClassName } : {})}
      {...(defaultPlaceholder(field.schema) ? { placeholder: defaultPlaceholder(field.schema) } : {})}
    />
  );
}

// LookupControl is the async entity-reference picker for an `x-clicky-lookup`
// field. It wraps Combobox and fetches options lazily through the form's
// LookupFetcher (from context): the head set loads when the menu opens and the
// (debounced) typed query drives server-side search. Single-select keeps
// allowCustomValue on so a value outside the option set still commits (e.g. an
// inline DSN). When no fetcher is wired it degrades to a free-text combobox.
export function LookupControl(props: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
  rootValue?: Record<string, unknown>;
}) {
  // A failed lookup is shown under the control until the next one succeeds; the
  // options already loaded stay as they were.
  const [error, setError] = useState<string>();
  const errorId = `${props.fieldId}-lookup-error`;
  return (
    <>
      <LookupInput {...props} onError={setError} {...(error ? { errorId } : {})} />
      {error && (
        <p id={errorId} role="alert" data-jsf-lookup-error className="text-xs text-destructive">
          {error}
        </p>
      )}
    </>
  );
}

function LookupInput({
  field,
  fieldId,
  readOnly,
  size,
  rootValue,
  onError,
  errorId,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
  rootValue?: Record<string, unknown>;
  onError: (message: string | undefined) => void;
  errorId?: string;
}) {
  const descriptor = field.lookup;
  const fetcher = useLookupFetcher(descriptor);
  const value = toText(field.value);
  const [options, setOptions] = useState<FieldOption[]>([]);
  const [loading, setLoading] = useState(false);

  // rootValue is read through a ref so onSearch stays referentially stable: a new
  // onSearch each render would retrigger Combobox's search effect on every
  // setOptions, looping. The scopeKey effect below re-fetches when scope changes.
  const rootRef = useRef(rootValue);
  rootRef.current = rootValue;

  const onSearch = useCallback(
    (query: string) => {
      if (!descriptor || !fetcher) return;
      setLoading(true);
      const root = rootRef.current;
      fetcher({ descriptor, query, ...(root ? { rootValue: root } : {}) })
        .then((next) => {
          setOptions(next);
          onError(undefined);
        })
        .catch((cause: unknown) => onError(cause instanceof Error ? cause.message : String(cause)))
        .finally(() => setLoading(false));
    },
    [descriptor, fetcher, onError],
  );

  // Re-fetch the head set when the scope (a sibling field, e.g. provider type)
  // changes so the out-of-scope set is replaced rather than shown stale.
  const scopeKey = descriptor ? JSON.stringify(resolveLookupScope(descriptor, rootValue)) : "";
  useEffect(() => {
    if (descriptor && fetcher) onSearch("");
    else setOptions([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, onSearch]);

  // A descriptor that declares a hierarchy browses its options as a tree rather
  // than scrolling one flat list. It owns the multi-value case too, since the
  // committed value is then an array rather than a single string.
  if (descriptor?.hierarchy) {
    return (
      <LookupTreeControl
        field={field}
        fieldId={fieldId}
        readOnly={readOnly}
        size={size}
        options={options}
        loading={loading}
        hierarchy={descriptor.hierarchy}
      />
    );
  }

  // A multi lookup commits an ARRAY, so it takes the tags picker rather than the
  // single-value combobox below — which would render the array as an empty box
  // and then overwrite it with a bare string. Without a fetcher the same control
  // renders the already-committed values with an empty option set.
  if (descriptor?.multi) {
    return (
      <TagsComboboxControl
        field={field}
        fieldId={fieldId}
        readOnly={readOnly}
        size={size}
        options={options}
        loading={loading}
        {...(fetcher ? { onSearch } : {})}
      />
    );
  }

  if (!descriptor || !fetcher) {
    return (
      <Combobox
        id={fieldId}
        options={withSyntheticValue([], value)}
        {...(field.nullable ? { clearable: true, clearLabel: `Clear ${field.label} to null`, onClear: () => field.onChange(null) } : {})}
        value={value}
        disabled={readOnly}
        size={size}
        allowCustomValue
        onChange={(v) => field.onChange(v)}
        {...comboboxAriaProps(field, fieldId)}
        {...(defaultPlaceholder(field.schema) ? { placeholder: defaultPlaceholder(field.schema) } : {})}
      />
    );
  }

  // A `format: "connection"` field is picked by its `connection://` ref from a
  // typed, grouped picker that can create the connection it is missing.
  if (field.schema.format === "connection") {
    return (
      <ConnectionLookupControl
        field={field}
        fieldId={fieldId}
        readOnly={readOnly}
        size={size}
        options={options}
        loading={loading}
        onSearch={onSearch}
      />
    );
  }

  return (
    <Combobox
      id={fieldId}
      options={withSyntheticValue(options, value).map(fieldOptionToComboboxOption)}
      {...(field.nullable ? { clearable: true, clearLabel: `Clear ${field.label} to null`, onClear: () => field.onChange(null) } : {})}
      value={value}
      disabled={readOnly}
      size={size}
      loading={loading}
      allowCustomValue={field.allowCustomValue ?? false}
      onSearch={onSearch}
      onChange={(v) => field.onChange(v)}
      {...comboboxAriaProps(field, fieldId)}
      {...(errorId ? { invalid: true as const, describedBy: errorId } : {})}
      {...(defaultPlaceholder(field.schema) ? { placeholder: defaultPlaceholder(field.schema) } : {})}
    />
  );
}

// TextareaControl edits a long-form string in a multi-line box. Read-only, it
// shows the value with line breaks preserved; editable, a resizable <textarea>.
// The raw string is committed unchanged so a consumer-permitted template token
// survives.
export function TextareaControl({
  field,
  fieldId,
  readOnly,
  size,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
}) {
  const text = toText(field.value);
  if (readOnly) {
    return (
      <span
        id={fieldId}
        data-jsf-input
        data-jsf-readonly
        className={cn("block whitespace-pre-wrap break-words text-foreground", labelSizeClass[size])}
        title={text || undefined}
      >
        {text || <span className="text-muted-foreground">—</span>}
      </span>
    );
  }
  return (
      <InputField
        as="textarea"
        prefix={field.prefix}
        suffix={field.suffix}
        clearable={field.nullable === true}
        clearLabel={`Clear ${field.label} to null`}
        onClear={() => field.onChange(null)}
        id={fieldId}
        data-jsf-input
        {...fieldAriaProps(field, fieldId)}
        rows={4}
        className="h-auto min-h-[5rem]"
        inputClassName={cn(labelSizeClass[size], field.inputClassName)}
        value={text}
        disabled={readOnly}
        placeholder={defaultPlaceholder(field.schema)}
        onChange={(value) => field.onChange(value)}
      />
  );
}

export function MarkdownControl({
  field,
  fieldId,
  readOnly,
  size,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
}) {
  const fallback = (
    <textarea
      id={fieldId}
      data-jsf-input
      {...fieldAriaProps(field, fieldId)}
      rows={6}
      className={cn(inputClass(size), "h-auto resize-y font-mono", field.prefix && "pl-8", field.suffix && "pr-8")}
      value={toText(field.value)}
      disabled={readOnly}
      placeholder={defaultPlaceholder(field.schema)}
      onChange={(e) => field.onChange(e.target.value)}
    />
  );

  return (
    <Suspense fallback={fallback}>
      <LazyMdxEditorField
        clearable={field.nullable === true}
        clearLabel={`Clear ${field.label} to null`}
        onClear={() => field.onChange(null)}
        id={fieldId}
        value={toText(field.value)}
        readOnly={readOnly}
        size={size}
        placeholder={defaultPlaceholder(field.schema)}
        onChange={(next) => field.onChange(next)}
        {...field.markdownOptions}
      />
    </Suspense>
  );
}

// DisplayControl renders a static, non-editable presentation element:
// Label/Title (heading), Message (info text), Line (divider), or Blank/Filler
// (spacer). It never collects a value; the heading/text source is the field's
// title (label) and, for "text", its description. Rendered identically in the
// form and the read-only Viewer.
export function DisplayControl({ field, size }: { field: FieldControl; size: FormSize }) {
  const variant = field.displayVariant ?? "text";
  if (variant === "divider") {
    return <hr data-jsf-input className="my-1 w-full border-t border-border" />;
  }
  if (variant === "spacer") {
    return <div data-jsf-input aria-hidden className="h-2" />;
  }
  if (variant === "heading") {
    return (
      <div
        data-jsf-input
        className={cn("border-b border-border pb-1 font-semibold text-foreground", labelSizeClass[size])}
      >
        {field.label}
      </div>
    );
  }
  const text = field.description ?? toText(field.value) ?? field.label;
  return (
    <p data-jsf-input className={cn("text-muted-foreground", labelSizeClass[size])}>
      {text || field.label}
    </p>
  );
}

// LinkControl renders a read-only external hyperlink. The
// href is field.href, falling back to the value when it is an absolute URL; with
// neither it degrades to a plain read-only value.
export function LinkControl({ field, fieldId, size }: { field: FieldControl; fieldId: string; size: FormSize }) {
  const text = toText(field.value);
  const href = field.href ?? (/^https?:\/\//i.test(text) ? text : undefined);
  if (!href) {
    return <ReadOnlyValue field={field} fieldId={fieldId} size={size} />;
  }
  return (
    <a
      id={fieldId}
      data-jsf-input
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className={cn("inline-flex items-center text-primary underline underline-offset-2", controlHeightClass[size], labelSizeClass[size])}
    >
      {text || field.label || href}
    </a>
  );
}

// HMR probe
// HMR probe 2
