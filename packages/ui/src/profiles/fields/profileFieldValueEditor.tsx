import { useMemo, useState } from "react";
import { Combobox } from "../../components/Combobox";
import { JSONPathField } from "../../components/JSONPathField";
import { JSONPathPlaygroundProvider } from "../../components/jsonPathPlaygroundContext";
import { JSONPathPlayground } from "../../expressions/playground/JSONPathPlayground";
import { SegmentedControl } from "../../components/SegmentedControl";
import { UiBraces, UiColumns, UiDatabase, UiFunctionSquare } from "../../icons";
import { CelTestButton } from "../cel/celEditor";
import { celFieldAccess } from "../cel/celPath";
import {
  evaluateJsonPath,
  useJsonPathSampleRows,
} from "../query/jsonPathSample";
import {
  inferredFilterKind,
  patchColumnFilter,
  type Patch,
  type ProfileColumn,
} from "../wizard/profileWizardModel";
import { EditorField, inputClassName } from "./profileFieldControls";
import {
  fieldModeLabel,
  patchForValueMode,
  valueModeOf,
  type ValueMode,
} from "./profileFieldValueMode";

/**
 * The starting points offered before a value is in hand.
 *
 * This header has only the field's name to go on — the sampled value lives in
 * the Test dialog, which is where the examples that fit it are offered. So
 * these stay deliberately generic and lead there.
 */
function celExamples(
  fieldName: string
): Array<{ label: string; expression: string }> {
  const field = celFieldAccess(fieldName);
  return [
    { label: "Use the entire row", expression: "row" },
    { label: `Read ${fieldName}`, expression: field.reference },
    {
      label: `Default ${fieldName} when missing`,
      expression: `${field.presence} ? ${field.reference} : ""`,
    },
    {
      label: `Convert ${fieldName} to text`,
      expression: `string(${field.reference})`,
    },
    {
      label: `Scale ${fieldName} by 1,000`,
      expression: `${field.reference} / 1000.0`,
    },
  ];
}

/**
 * How the column's value is produced: read off a row key, computed by CEL, or
 * selected by a JSONPath. They are alternatives, so one segmented control picks
 * the mode and only that mode's input is shown; switching clears the keys of the
 * others, so a column never carries two.
 *
 * The filter's field (`filter.field`) is shown here too, since it is where the
 * value comes from: an optional override in field mode, where the server filters
 * on the source, and what makes the value filterable in CEL and JSONPath modes.
 */
export function ProfileFieldValueEditor({
  field,
  columns,
  providerType,
  onChange,
}: {
  field: ProfileColumn;
  columns: 1 | 2;
  providerType?: string | undefined;
  onChange: (patch: Patch<ProfileColumn>) => void;
}) {
  const rows = useJsonPathSampleRows();
  const state = valueModeOf(field);
  // The keys say which mode a column is in, but a column with none of them set —
  // a fresh CEL choice, before anything is typed — says nothing. The choice is
  // remembered for that column until its keys take over.
  const [chosen, setChosen] = useState<{ name: string; mode: ValueMode }>();
  const mode =
    state.mode === "field" && chosen?.name === field.name
      ? chosen.mode
      : state.mode;
  const fieldLabel = fieldModeLabel(providerType);
  const wide = columns === 2 ? "sm:col-span-2" : "";

  return (
    <>
      <div className="grid content-start gap-2">
        <span className="text-sm font-medium">Value source</span>
        <SegmentedControl<ValueMode | "invalid">
          aria-label="Value source"
          size="sm"
          // "invalid" matches no segment, so a column carrying two modes has none
          // selected rather than one picked for it.
          value={mode}
          options={[
            { id: "field", label: fieldLabel, icon: <UiColumns /> },
            { id: "cel", label: "CEL", icon: <UiFunctionSquare /> },
            { id: "jsonpath", label: "JSONPath", icon: <UiBraces /> },
          ]}
          onChange={(target) => {
            if (target === "invalid") return;
            setChosen({ name: field.name, mode: target });
            onChange(patchForValueMode({ current: state, target }));
          }}
        />
        {state.mode === "invalid" ? (
          <p role="alert" className="text-xs text-destructive">
            {state.message}
          </p>
        ) : null}
        {mode === "field" ? (
          <>
            <FieldNameInput
              field={field}
              label={fieldLabel}
              onChange={onChange}
            />
            <FilterFieldInput
              field={field}
              variant="override"
              onChange={onChange}
            />
          </>
        ) : null}
      </div>
      {/* The expression editors need the room, so they take the whole row
          beneath the name and the source control rather than half of it. */}
      {mode === "cel" ? (
        <div className={`grid gap-2 ${wide}`}>
          <CelInput field={field} rows={rows} onChange={onChange} />
          <FilterFieldInput
            field={field}
            variant="computed"
            onChange={onChange}
          />
        </div>
      ) : null}
      {mode === "jsonpath" ? (
        <div className={`grid gap-2 ${wide}`}>
          <JsonPathInput field={field} rows={rows} onChange={onChange} />
          <FilterFieldInput
            field={field}
            variant="computed"
            onChange={onChange}
          />
        </div>
      ) : null}
    </>
  );
}

/** Whether the column offers a filter at all: not switched off, and of a type
 *  that has a control. */
function filterOffered(field: ProfileColumn): boolean {
  const filter = field.filter ?? {};
  if (filter.disabled || filter.kind === "none") return false;
  return (filter.kind ?? inferredFilterKind(field)) !== "none";
}

/**
 * The filter's `filter.field`, shown where it belongs to the value.
 *
 * For a plain field read the server filters on the source itself, so there is
 * nothing to enter and only a differing field — an analyzed text field filtered
 * through its `.keyword` sibling — is shown, as an override. For a CEL or
 * JSONPath value there is no field of its own to infer, so this is what makes it
 * filterable at all. Either way it is the same stored `filter.field`.
 */
function FilterFieldInput({
  field,
  variant,
  onChange,
}: {
  field: ProfileColumn;
  variant: "override" | "computed";
  onChange: (patch: Patch<ProfileColumn>) => void;
}) {
  const [opened, setOpened] = useState<string>();
  const stored = field.filter?.field;
  const label =
    variant === "computed" ? "Filter on field" : "Filter on a different field";
  const differs = Boolean(stored) && stored !== (field.source || field.name);
  if (!filterOffered(field)) return null;
  if (variant === "override" && !differs && opened !== field.name) {
    return (
      <button
        type="button"
        className="justify-self-start text-xs text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => setOpened(field.name)}
      >
        Filter on a different field…
      </button>
    );
  }
  return (
    <EditorField
      label={label}
      icon={<UiDatabase />}
      help={
        variant === "computed"
          ? "The indexed field the filter narrows on. A computed value has no field of its own, so filtering is off without it."
          : "Filter on another field than the one this column reads, such as the .keyword sibling of an analyzed text field. Clear it to filter on the source again."
      }
    >
      <input
        aria-label={label}
        value={stored ?? ""}
        className={inputClassName}
        placeholder={
          variant === "computed"
            ? "Required to filter this value"
            : field.source || field.name
        }
        onChange={(event) =>
          onChange({
            filter: patchColumnFilter(field.filter, {
              field: event.target.value || undefined,
            }),
          })
        }
      />
      {variant === "computed" && !stored ? (
        <span className="text-xs font-normal text-muted-foreground">
          Filtering is off without it.
        </span>
      ) : null}
    </EditorField>
  );
}

function FieldNameInput({
  field,
  label,
  onChange,
}: {
  field: ProfileColumn;
  label: string;
  onChange: (patch: Patch<ProfileColumn>) => void;
}) {
  const rows = useJsonPathSampleRows();
  const options = useMemo(
    () => sampledFieldNames(rows).map((name) => ({ value: name, label: name })),
    [rows]
  );
  return (
    <EditorField
      label={label}
      icon={<UiColumns />}
      help="The row key the value is read from, copied into the name; blank reads the name itself. Suggestions come from the sample."
    >
      <Combobox
        ariaLabel={label}
        value={field.source ?? ""}
        options={options}
        placeholder={field.name}
        onChange={(next) => onChange({ source: next || undefined })}
      />
    </EditorField>
  );
}

function CelInput({
  field,
  rows,
  onChange,
}: {
  field: ProfileColumn;
  rows: unknown[];
  onChange: (patch: Patch<ProfileColumn>) => void;
}) {
  return (
    <div className="grid gap-1.5 text-sm font-medium">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <UiFunctionSquare className="shrink-0 text-[15px] text-muted-foreground" />
          CEL expression
        </span>
        <span className="flex items-center gap-2">
          <select
            aria-label="CEL examples"
            value=""
            className="h-8 rounded-md border border-input bg-background px-2 text-xs font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            onChange={(event) => onChange({ cel: event.target.value })}
          >
            <option value="">Examples</option>
            {celExamples(field.name).map((example) => (
              <option key={example.label} value={example.expression}>
                {example.label}
              </option>
            ))}
          </select>
          <CelTestButton
            value={field.cel ?? ""}
            scope="row"
            rows={rows}
            title={field.name}
            onChange={(next) => onChange({ cel: next || undefined })}
          />
        </span>
      </div>
      <textarea
        aria-label="CEL expression"
        rows={4}
        value={field.cel ?? ""}
        className={`${inputClassName} resize-y font-mono text-xs`}
        placeholder="Expression computing the value from row"
        onChange={(event) => onChange({ cel: event.target.value || undefined })}
      />
      <span className="text-xs font-normal text-muted-foreground">
        Computes the value from row.
      </span>
    </div>
  );
}

function JsonPathInput({
  field,
  rows,
  onChange,
}: {
  field: ProfileColumn;
  rows: unknown[];
  onChange: (patch: Patch<ProfileColumn>) => void;
}) {
  return (
    <EditorField
      label="JSONPath"
      icon={<UiBraces />}
      help="Path computing the value, rooted at the row or at the Source a pick sets."
    >
      <JSONPathPlaygroundProvider playground={JSONPathPlayground}>
        <JSONPathField
          aria-label="JSONPath"
          value={field.jsonpath ?? ""}
          onChange={(next) => onChange({ jsonpath: next || undefined })}
          // A path picked out of a JSON-encoded column sets the Source it needs in
          // the same edit rather than leaving the author to pair the two by hand.
          // A path picked outside one clears it: alongside a jsonpath, Source is
          // the root, and a stale root re-roots the new path at a column it was
          // never written against.
          onSelectPath={(next, { root }) =>
            onChange({ jsonpath: next || undefined, source: root })
          }
          {...(field.source ? { source: field.source } : {})}
          {...(rows.length === 0 ? {} : { json: rows[0], rows })}
          evaluate={evaluateJsonPath}
        />
      </JSONPathPlaygroundProvider>
    </EditorField>
  );
}

/** The keys the sampled rows carry, nested documents as dotted paths — the form
 *  the query engine resolves a source by. */
function sampledFieldNames(rows: unknown[]): string[] {
  const names = new Set<string>();
  const visit = (node: unknown, prefix: string, depth: number) => {
    if (typeof node !== "object" || node === null || Array.isArray(node))
      return;
    for (const [key, value] of Object.entries(node)) {
      const path = prefix ? `${prefix}.${key}` : key;
      names.add(path);
      if (depth < 3) visit(value, path, depth + 1);
    }
  };
  for (const row of rows.slice(0, 20)) visit(row, "", 1);
  return [...names];
}
