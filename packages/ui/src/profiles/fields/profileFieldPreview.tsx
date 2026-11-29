import { useMemo, useState } from "react";
import { FilterBar } from "../../components/FilterBar";
import { LabelIcon } from "../../data/Icon";
import {
  serverFiltersToFilterBar,
  type DataTableColumnFilter,
  type DataTableFilterKind,
  type DataTableServerColumn,
} from "../../data/data-table-server-filters";
import type { DataTableFilterSelection } from "../../data/data-table-filter-values";
import { useJsonPathSampleRows } from "../query/jsonPathSample";
import {
  inferredFilterKind,
  PROFILE_FILTER_DEFAULT_LIMIT,
  PROFILE_FILTER_KIND_OPTIONS,
  type ProfileColumn,
} from "../wizard/profileWizardModel";
import { profileFilterKindIcon } from "./profileFieldIcons";
import { sampleFieldValue, sampledValues } from "./profileFieldSample";

const PREVIEW_FILTER_KEY = "preview";

/**
 * The field's value as the sample holds it, or why the sample holds none.
 *
 * It sits with the value source it previews. The filter control the field would
 * offer is previewed where the filter is configured (ProfileFieldFilterPreview),
 * and how the value renders as a table cell where the data type is chosen
 * (ProfileFieldTypeField).
 */
export function ProfileFieldPreview({
  field,
  columns,
}: {
  field: ProfileColumn;
  columns: 1 | 2;
}) {
  const rows = useJsonPathSampleRows();
  const sample = useMemo(() => sampleFieldValue(rows, field), [rows, field]);

  return (
    <section
      aria-label="Preview"
      className={`grid gap-3 rounded-md border bg-muted/20 p-3 ${columns === 2 ? "sm:col-span-2" : ""}`}
    >
      <p className="text-sm font-medium">Preview</p>
      {sample.status === "none" ? (
        <p className="text-xs text-muted-foreground">{sample.message}</p>
      ) : (
        <p className="min-w-0 break-words font-mono text-xs">
          {typeof sample.value === "string" ? sample.value : JSON.stringify(sample.value)}
        </p>
      )}
    </section>
  );
}

/**
 * What the field would offer as a filter for the values the sample holds, shown
 * below the filter's options. Absent when filtering is off, and until the sample
 * holds a value to build the control from (the Preview above says why not).
 *
 * The control is the FilterBar one the results table builds from the same column
 * description, not a mock of it.
 */
export function ProfileFieldFilterPreview({ field }: { field: ProfileColumn }) {
  const rows = useJsonPathSampleRows();
  const sample = useMemo(() => sampleFieldValue(rows, field), [rows, field]);
  const filter = field.filter ?? {};
  const kind = filter.disabled ? "none" : (filter.kind ?? inferredFilterKind(field));
  if (sample.status === "none" || kind === "none") return null;
  return <FilterPreview field={field} rows={rows} kind={kind} />;
}

function FilterPreview({
  field,
  rows,
  kind,
}: {
  field: ProfileColumn;
  rows: unknown[];
  kind: string;
}) {
  const [selection, setSelection] = useState<DataTableFilterSelection>({});
  const label = PROFILE_FILTER_KIND_OPTIONS.find((option) => option.value === kind)?.label ?? kind;
  const config = useMemo(
    () =>
      serverFiltersToFilterBar(
        [previewFilterColumn(field, rows, kind)],
        selection,
        setSelection,
      ),
    [field, kind, rows, selection],
  );

  return (
    <div role="group" aria-label="Filter preview" className="grid gap-1.5">
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        Filter preview
        <LabelIcon
          icon={profileFilterKindIcon(kind)}
          className="text-[14px]"
        />
        <span>{label}</span>
      </span>
      <FilterBar
        filters={config.filters}
        {...(config.timeRange ? { timeRange: config.timeRange } : {})}
        overflowMode="wrap"
        className="rounded-md border bg-background px-2"
      />
    </div>
  );
}

function previewFilterColumn(
  field: ProfileColumn,
  rows: unknown[],
  kind: string,
): DataTableServerColumn {
  const values = sampledValues(rows, field);
  const numbers = values.filter(
    (value): value is number => typeof value === "number",
  );
  const filter: DataTableColumnFilter = {
    // "match" is a pattern list the server compiles; the control is the same
    // value list as "terms".
    kind: (kind === "match" ? "terms" : kind) as DataTableFilterKind,
    ...(field.filter?.options
      ? { options: field.filter.options.map((value) => ({ value })) }
      : {
          options: [...new Set(values.map(String))]
            .slice(0, field.filter?.limit ?? PROFILE_FILTER_DEFAULT_LIMIT)
            .map((value) => ({ value })),
        }),
    ...(numbers.length > 0
      ? { min: Math.min(...numbers), max: Math.max(...numbers) }
      : {}),
    ...(field.unit === "s" ? { unit: "s" } : {}),
  };
  return {
    name: field.name,
    label: field.label ?? field.name,
    filterKey: PREVIEW_FILTER_KEY,
    filter,
  };
}
