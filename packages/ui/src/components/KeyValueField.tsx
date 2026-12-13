import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { UiAdd, UiTrash } from "../icons";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { IconButton } from "./IconButton";
import { InputField } from "./InputField";

export type KeyValueEntry = { key: string; value: string };

/** What a custom `renderValue` receives for one row. */
export type KeyValueFieldValueProps = {
  value: string;
  onChange: (next: string) => void;
  id: string;
  readOnly: boolean;
  invalid: boolean;
  "aria-label": string;
};

export type KeyValueFieldProps = {
  /** A record, or ordered entries (which keep their order and may be edited into a duplicate). */
  value: Readonly<Record<string, string>> | readonly KeyValueEntry[];
  /**
   * Called with the whole next value, in the shape chosen by `output`. It is not called while the
   * rows are invalid (a duplicate or missing key), so the host never receives a value that lost data.
   */
  onChange: (next: Record<string, string> | KeyValueEntry[]) => void;
  /** `record` (default) emits a `Record<string, string>`; `entries` emits ordered `{ key, value }` rows. */
  output?: "record" | "entries";
  /** Reports whether the rows are valid whenever an edit changes that, so a host can disable Save. */
  onValidityChange?: (valid: boolean) => void;
  /** Replaces the plain text input for the value, e.g. a select or a masked field. */
  renderValue?: (props: KeyValueFieldValueProps) => ReactNode;
  readOnly?: boolean;
  disabled?: boolean;
  keyLabel?: string;
  valueLabel?: string;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  /** Label of the add-row button. Defaults to "Add". */
  addLabel?: string;
  /** Shown when there are no rows. */
  emptyMessage?: ReactNode;
  id?: string;
  className?: string;
};

type Row = { id: string; key: string; value: string };
type RowError = "duplicate" | "missing-key";

const ROW_ERROR_TEXT: Record<RowError, string> = {
  duplicate: "Duplicate key",
  "missing-key": "Key is required",
};

function toEntries(value: KeyValueFieldProps["value"]): KeyValueEntry[] {
  if (Array.isArray(value)) return (value as readonly KeyValueEntry[]).map(({ key, value: v }) => ({ key, value: v }));
  return Object.entries(value as Record<string, string>).map(([key, v]) => ({ key, value: v }));
}

const isBlank = (row: Pick<Row, "key" | "value">) => row.key === "" && row.value === "";

function committedEntries(rows: readonly Row[]): KeyValueEntry[] {
  return rows.filter((row) => !isBlank(row)).map(({ key, value }) => ({ key, value }));
}

/** One error per offending row id: a key used twice, or a value with no key. */
function validateRows(rows: readonly Row[]): Map<string, RowError> {
  const errors = new Map<string, RowError>();
  const used = new Map<string, number>();
  for (const row of rows) if (row.key !== "") used.set(row.key, (used.get(row.key) ?? 0) + 1);
  for (const row of rows) {
    if (row.key === "" && row.value !== "") errors.set(row.id, "missing-key");
    else if (row.key !== "" && (used.get(row.key) ?? 0) > 1) errors.set(row.id, "duplicate");
  }
  return errors;
}

/**
 * Editable key/value rows. Every row has a stable id, so renaming a key edits the same input in
 * place instead of remounting it (a list keyed by the key string loses focus on every keystroke).
 * Duplicate and missing keys are flagged inline and withheld from `onChange`.
 */
export function KeyValueField({
  value,
  onChange,
  output = "record",
  onValidityChange,
  renderValue,
  readOnly = false,
  disabled = false,
  keyLabel = "Key",
  valueLabel = "Value",
  keyPlaceholder,
  valuePlaceholder,
  addLabel = "Add",
  emptyMessage = "No entries",
  id,
  className,
}: KeyValueFieldProps) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const nextRowId = useRef(0);
  const makeRows = useCallback(
    (entries: readonly KeyValueEntry[]): Row[] =>
      entries.map((entry) => ({ ...entry, id: `${baseId}-row-${nextRowId.current++}` })),
    [baseId],
  );

  const [rows, setRows] = useState<Row[]>(() => makeRows(toEntries(value)));
  const [initialValue] = useState(() => JSON.stringify(toEntries(value)));
  const lastCommitted = useRef(initialValue);
  const lastValid = useRef(true);
  const inert = readOnly || disabled;
  const errors = validateRows(rows);

  useEffect(() => {
    const incoming = JSON.stringify(toEntries(value));
    if (incoming === lastCommitted.current) return;
    lastCommitted.current = incoming;
    setRows(makeRows(toEntries(value)));
  }, [value, makeRows]);

  function commit(nextRows: Row[]) {
    setRows(nextRows);
    const valid = validateRows(nextRows).size === 0;
    if (lastValid.current !== valid) {
      lastValid.current = valid;
      onValidityChange?.(valid);
    }
    if (!valid) return;
    const entries = committedEntries(nextRows);
    lastCommitted.current = JSON.stringify(entries);
    onChange(output === "entries" ? entries : Object.fromEntries(entries.map(({ key, value: v }) => [key, v])));
  }

  const update = (rowId: string, patch: Partial<Pick<Row, "key" | "value">>) =>
    commit(rows.map((row) => (row.id === rowId ? { ...row, ...patch } : row)));

  return (
    <div data-slot="key-value-field" className={cn("space-y-density-2", className)}>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">{emptyMessage}</p>}
      {rows.map((row) => {
        const error = errors.get(row.id);
        const errorId = `${row.id}-error`;
        const valueId = `${row.id}-value`;
        return (
          <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] items-start gap-density-2">
            <div className="min-w-0 space-y-density-1">
              <InputField
                value={row.key}
                aria-label={keyLabel}
                readOnly={readOnly}
                disabled={disabled}
                invalid={error !== undefined}
                {...(error ? { "aria-describedby": errorId } : {})}
                {...(keyPlaceholder ? { placeholder: keyPlaceholder } : {})}
                onChange={(next) => update(row.id, { key: next })}
              />
              {error && (
                <p id={errorId} className="text-xs text-destructive">
                  {ROW_ERROR_TEXT[error]}
                </p>
              )}
            </div>
            <div className="min-w-0">
              {renderValue ? (
                renderValue({
                  value: row.value,
                  onChange: (next) => update(row.id, { value: next }),
                  id: valueId,
                  readOnly: inert,
                  invalid: false,
                  "aria-label": valueLabel,
                })
              ) : (
                <InputField
                  id={valueId}
                  value={row.value}
                  aria-label={valueLabel}
                  readOnly={readOnly}
                  disabled={disabled}
                  {...(valuePlaceholder ? { placeholder: valuePlaceholder } : {})}
                  onChange={(next) => update(row.id, { value: next })}
                />
              )}
            </div>
            {!inert && (
              <IconButton
                icon={UiTrash}
                label={`Remove ${row.key || "row"}`}
                className="mt-density-2"
                onClick={() => commit(rows.filter((candidate) => candidate.id !== row.id))}
              />
            )}
          </div>
        );
      })}
      {!inert && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRows([...rows, { id: `${baseId}-row-${nextRowId.current++}`, key: "", value: "" }])}
        >
          <UiAdd /> {addLabel}
        </Button>
      )}
    </div>
  );
}
