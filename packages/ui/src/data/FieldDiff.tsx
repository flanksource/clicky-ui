import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { valuesEqual } from "./field-diff-model";

export type FieldDiffRow = {
  /** The field's name; also the row key, so it must be unique within `rows`. */
  field: string;
  before: unknown;
  after: unknown;
  /** Where the value is written, e.g. a column or API path. The column appears when any row has one. */
  location?: ReactNode;
  /** Overrides the computed comparison, for values that are equal in meaning but not in form (`"10.0"` and `"10.00"`). */
  changed?: boolean;
};

export type FieldDiffSide = "before" | "after";

export type FieldDiffProps = {
  rows: readonly FieldDiffRow[];
  /** Renders one cell value. Defaults to `FieldDiffValue`. */
  renderValue?: (value: unknown, context: { row: FieldDiffRow; side: FieldDiffSide }) => ReactNode;
  /** Column headings. Default: Field, Before, After, Location. */
  columnLabels?: Partial<Record<"field" | FieldDiffSide | "location", ReactNode>>;
  /** Shown instead of the table when `rows` is empty. */
  emptyMessage?: ReactNode;
  className?: string;
};

/** The default cell renderer: absent and empty values are named, strings are monospaced, the rest is JSON. */
export function FieldDiffValue({ value }: { value: unknown }) {
  if (value === undefined) return <span className="text-muted-foreground">absent</span>;
  if (value === null || value === "") return <span className="text-muted-foreground">empty</span>;
  return <span className="break-words font-mono">{typeof value === "string" ? value : JSON.stringify(value)}</span>;
}

const DEFAULT_LABELS = { field: "Field", before: "Before", after: "After", location: "Location" } as const;

/**
 * A field-by-field comparison table: what a field was, what it becomes, and where it is written.
 * Rows whose value changed are tinted (before reads as removed, after as added) and announced to
 * screen readers; unchanged rows stay plain, so drift stands out in a long list.
 */
export function FieldDiff({ rows, renderValue, columnLabels, emptyMessage = "No fields to compare", className }: FieldDiffProps) {
  if (rows.length === 0) return <div className="text-sm text-muted-foreground">{emptyMessage}</div>;

  const labels = { ...DEFAULT_LABELS, ...columnLabels };
  const showLocation = rows.some((row) => row.location !== undefined);
  const render = (row: FieldDiffRow, side: FieldDiffSide) =>
    renderValue ? renderValue(row[side], { row, side }) : <FieldDiffValue value={row[side]} />;

  return (
    <div className={cn("overflow-auto rounded-md border border-border", className)}>
      <table data-slot="field-diff" className="w-full text-xs">
        <thead className="bg-muted/40 uppercase text-muted-foreground">
          <tr>
            {(["field", "before", "after", ...(showLocation ? ["location" as const] : [])] as const).map((column) => (
              <th key={column} scope="col" className="px-density-3 py-density-2 text-left font-medium">
                {labels[column]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const changed = row.changed ?? !valuesEqual(row.before, row.after);
            return (
              <tr key={row.field} data-changed={changed} className="border-t border-border align-top">
                <th scope="row" className="px-density-3 py-density-1 text-left font-medium">
                  {row.field}
                  {changed && <span className="sr-only">changed</span>}
                </th>
                <td className={cn("px-density-3 py-density-1", changed && "bg-destructive/10")}>{render(row, "before")}</td>
                <td className={cn("px-density-3 py-density-1", changed && "bg-emerald-500/10")}>{render(row, "after")}</td>
                {showLocation && <td className="px-density-3 py-density-1 font-mono text-muted-foreground">{row.location}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
