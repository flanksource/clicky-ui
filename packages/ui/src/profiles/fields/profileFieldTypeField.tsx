import { useCallback, useEffect, useMemo, useState } from "react";
import { Clicky } from "../../data/Clicky";
import { UiFileType } from "../../icons";
import type { ComboboxOption } from "../../components/combobox-types";
import { useJsonPathSampleRows } from "../query/jsonPathSample";
import type { Patch, ProfileColumn } from "../wizard/profileWizardModel";
import { EnumField } from "./profileFieldControls";
import { profileTypeOptions } from "./profileFieldIcons";
import {
  sampleFieldValue,
  useTypeCell,
  type TypeCellState,
} from "./profileFieldSample";
import { PROFILE_FIELD_TYPES } from "./profileFieldTypes";

/**
 * The Data type dropdown, with each type's rendering of the sampled value in its
 * option.
 *
 * Every type asks the mapping endpoint for itself, so the cell is the real one
 * and the server's verdict is the real one: a type it rejects the value for is
 * left out of the list, since choosing it could only break the column. The
 * field's own type stays listed regardless, marked, so the value is still
 * visible and changeable. With no sample, or while the previews load, every type
 * is listed bare — the dropdown never waits on the server to offer a choice.
 */
export function ProfileFieldTypeField({
  field,
  onChange,
}: {
  field: ProfileColumn;
  onChange: (patch: Patch<ProfileColumn>) => void;
}) {
  const rows = useJsonPathSampleRows();
  const sample = useMemo(() => sampleFieldValue(rows, field), [rows, field]);
  const [cells, setCells] = useState<Record<string, TypeCellState>>({});
  const report = useCallback(
    (type: string, state: TypeCellState) =>
      setCells((current) =>
        current[type] === state ? current : { ...current, [type]: state },
      ),
    [],
  );
  const options = useMemo(
    () =>
      sample.status === "found"
        ? typeOptions({ cells, current: field.type })
        : profileTypeOptions,
    [sample.status, cells, field.type],
  );

  return (
    <>
      {sample.status === "found"
        ? PROFILE_FIELD_TYPES.map((type) => (
            <TypeCellLoader
              key={type}
              type={type}
              value={sample.value}
              // Format and unit are the field's own, so they belong to the
              // type it has; every other option shows its type's default.
              {...(type === field.type && field.format ? { format: field.format } : {})}
              {...(type === field.type && field.unit ? { unit: field.unit } : {})}
              onState={report}
            />
          ))
        : null}
      <EnumField
        label="Data type"
        icon={<UiFileType />}
        help="Value shape and default formatting; independent of Role. Each option shows how the sampled value renders as that type; types the value cannot take are left out."
        value={field.type ?? ""}
        options={options}
        placeholder="Auto detect"
        menuWidth={420}
        onChange={(next) => onChange({ type: next })}
      />
    </>
  );
}

/** Asks for one type's cell and reports the answer up. It renders nothing: the
 *  dropdown is the only place the answer is shown. */
function TypeCellLoader({
  type,
  value,
  format,
  unit,
  onState,
}: {
  type: string;
  value: unknown;
  format?: string;
  unit?: string;
  onState: (type: string, state: TypeCellState) => void;
}) {
  const state = useTypeCell({ type, value, format, unit });
  useEffect(() => onState(type, state), [onState, type, state]);
  return null;
}

function typeOptions({
  cells,
  current,
}: {
  cells: Record<string, TypeCellState>;
  current: string | undefined;
}): ComboboxOption[] {
  return profileTypeOptions.flatMap((option): ComboboxOption[] => {
    const cell = cells[option.value];
    if (!cell || cell.status === "pending") return [option];
    if (cell.status === "error") {
      // A rejected type is left out, unless it is the one the field has.
      if (option.value !== current) return [];
      return [
        {
          ...option,
          title: cell.message,
          trailing: (
            <span className="text-xs font-medium text-destructive">
              Incompatible
            </span>
          ),
        },
      ];
    }
    if (cell.status === "empty") {
      return [
        {
          ...option,
          trailing: (
            <span className="text-xs italic text-muted-foreground">
              No value
            </span>
          ),
        },
      ];
    }
    return [
      {
        ...option,
        trailing: (
          // Only the cell is the point: the table's header, menu and row count
          // are chrome around one value, so they are hidden rather than rebuilt.
          <span className="block max-w-[16rem] min-w-0 overflow-hidden text-sm [&_[data-layout=table]>.shrink-0]:hidden [&_[data-slot=filter-bar]]:hidden [&_[data-testid=data-table-scroll]]:border-0 [&_thead]:hidden">
            <Clicky data={cell.document} />
          </span>
        ),
      },
    ];
  });
}
