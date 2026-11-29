import { Button } from "../../components/button";
import {
  UiColumns,
  UiEyeClosed,
  UiPalette,
  UiScale,
  UiTableProperties,
  UiTag,
} from "../../icons";
import { EditorField, EnumField, inputClassName } from "./profileFieldControls";
import { ProfileFieldFilterEditor } from "./profileFieldFilterEditor";
import { ProfileFieldPreview } from "./profileFieldPreview";
import { ProfileFieldTypeField } from "./profileFieldTypeField";
import { ProfileFieldValueEditor } from "./profileFieldValueEditor";
import {
  profileFormatOptions,
  profileRoleOptions,
  profileTypeIcon,
  profileUnitOptions,
} from "./profileFieldIcons";
import type { Patch, ProfileColumn } from "../wizard/profileWizardModel";

type FieldActions = {
  selected: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSelectedChange: (selected: boolean) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
};

export const profileFieldEditorEmptyMessage =
  "Add a column or run a sample to discover fields.";

/** Ordering, removal and inclusion — the operations that act on the field as a
 *  whole rather than on one of its properties. */
export function ProfileFieldEditorActions({
  canMoveUp,
  canMoveDown,
  selected,
  onSelectedChange,
  onMoveUp,
  onMoveDown,
  onRemove,
}: FieldActions) {
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={!canMoveUp}
        onClick={onMoveUp}
      >
        Move up
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={!canMoveDown}
        onClick={onMoveDown}
      >
        Move down
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={onRemove}>
        Remove
      </Button>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={selected}
          onChange={(event) => onSelectedChange(event.target.checked)}
        />
        Include
      </label>
    </>
  );
}

/**
 * Everything about a column that a grid cell cannot hold, in the order an
 * author works through it: the name and where the value comes from, side by side
 * (with the value's preview), whether it is hidden, how it is displayed (label, type,
 * role, format, unit, width), then how it is filtered — the filter type and, last, the
 * options of that type. A hidden field is never rendered and offers no filter, so it
 * keeps only its name, value source, preview and type.
 * `columns` is explicit rather than a `sm:` breakpoint
 * because the wizard mounts this in a ~380px pane on a wide viewport, where
 * viewport-based breakpoints would wrongly go two-up.
 */
export function ProfileFieldEditorForm({
  field,
  columns = 2,
  providerType,
  onChange,
}: {
  field: ProfileColumn;
  columns?: 1 | 2;
  /** The profile's provider type, which names the field mode of Value source
   *  ("OpenSearch field" for opensearch). Absent reads as a generic "Field". */
  providerType?: string | undefined;
  onChange: (patch: Patch<ProfileColumn>) => void;
}) {
  const wide = columns === 2 ? "sm:col-span-2" : "";
  const hidden = field.hidden ?? false;
  return (
    <div className={`grid gap-4 ${columns === 2 ? "sm:grid-cols-2" : ""}`}>
      <EditorField
        label="Name"
        icon={profileTypeIcon(field.type)}
        help="Public field name used by tables, filters, APIs, and every export."
      >
        <input
          aria-label="Name"
          value={field.name}
          className={inputClassName}
          onChange={(event) => onChange({ name: event.target.value })}
        />
      </EditorField>
      <ProfileFieldValueEditor
        field={field}
        columns={columns}
        providerType={providerType}
        onChange={onChange}
      />
      <ProfileFieldPreview field={field} columns={columns} />
      <label className={`flex items-center gap-2 text-sm font-medium ${wide}`}>
        <input
          type="checkbox"
          checked={hidden}
          onChange={(event) => onChange({ hidden: event.target.checked })}
        />
        <UiEyeClosed className="text-[15px] text-muted-foreground" />
        Hide this field in the default table
      </label>
      {!hidden && (
        <EditorField
          label="Display label"
          icon={<UiTag />}
          help="Optional table header; blank uses the field name."
        >
          <input
            aria-label="Display label"
            value={field.label ?? ""}
            className={inputClassName}
            placeholder={field.name}
            onChange={(event) =>
              onChange({ label: event.target.value || undefined })
            }
          />
        </EditorField>
      )}
      <ProfileFieldTypeField field={field} onChange={onChange} />
      {!hidden && (
        <ProfileFieldDisplayOptions field={field} onChange={onChange} />
      )}
      {!hidden && (
        <ProfileFieldFilterEditor
          field={field}
          columns={columns}
          onChange={onChange}
        />
      )}
    </div>
  );
}

/** How a shown column's cells behave and render: its role, formatter, unit and
 *  width. None of it applies to a hidden column, which is never rendered. */
function ProfileFieldDisplayOptions({
  field,
  onChange,
}: {
  field: ProfileColumn;
  onChange: (patch: Patch<ProfileColumn>) => void;
}) {
  return (
    <>
      <EnumField
        label="Role"
        icon={<UiTableProperties />}
        help="Optional table behavior. Timestamp also types the field as datetime, since it is the column the date-range control reads."
        value={field.kind ?? ""}
        options={profileRoleOptions}
        placeholder="Standard field"
        // Naming the time column and leaving it typed as a string is a state
        // nobody wants: the header drives a date range while the cell renders
        // raw. The wizard already couples the two (mapTimestampColumn); doing
        // it here too is what keeps the per-field editor from undoing it.
        onChange={(next) =>
          onChange(
            next === "timestamp"
              ? { kind: next, type: "datetime" }
              : { kind: next },
          )
        }
      />
      <EnumField
        label="Format"
        icon={<UiPalette />}
        help="Optional formatter; Unit takes precedence when both are set."
        value={field.format ?? ""}
        options={profileFormatOptions}
        placeholder="From Type"
        onChange={(next) => onChange({ format: next })}
      />
      <EnumField
        label="Unit"
        icon={<UiScale />}
        help="Numeric scaling for number, duration, or bytes Types."
        value={field.unit ?? ""}
        options={profileUnitOptions}
        placeholder="No unit"
        onChange={(next) => onChange({ unit: next })}
      />
      <EditorField
        label="Max width (characters)"
        icon={<UiColumns />}
        help="Maximum rendered width; blank uses the table default."
      >
        <input
          aria-label="Max width (characters)"
          type="number"
          min={1}
          value={field.width ?? ""}
          className={inputClassName}
          placeholder="Auto"
          onChange={(event) =>
            onChange({
              width: event.target.value
                ? Number(event.target.value)
                : undefined,
            })
          }
        />
      </EditorField>
    </>
  );
}

/** The wizard's carded inspector: names the field itself, because its field
 *  list has no header to do it. The editor route composes the parts instead,
 *  since its Workspace pane header already carries the name. */
export function ProfileFieldEditor({
  field,
  onChange,
  ...actions
}: FieldActions & {
  field?: ProfileColumn | undefined;
  onChange: (patch: Patch<ProfileColumn>) => void;
}) {
  if (!field) {
    return (
      <section className="grid min-h-64 place-items-center rounded-xl border border-dashed text-sm text-muted-foreground">
        {profileFieldEditorEmptyMessage}
      </section>
    );
  }

  return (
    <section className="overflow-auto rounded-xl border bg-card p-5">
      <div className="mb-5 flex flex-wrap items-start gap-2 border-b pb-4">
        <div className="mr-auto min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Field editor
          </p>
          <h3 className="mt-1 truncate font-mono text-sm font-semibold">
            {field.name}
          </h3>
        </div>
        <ProfileFieldEditorActions {...actions} />
      </div>
      <ProfileFieldEditorForm field={field} onChange={onChange} />
    </section>
  );
}
