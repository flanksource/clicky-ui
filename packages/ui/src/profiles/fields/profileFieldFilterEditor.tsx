import { useState } from "react";
import {
  UiDatabase,
  UiListChecks,
  UiListDashes,
  UiListOrdered,
  UiMagicWand,
  UiProhibit,
} from "../../icons";
import {
  SegmentedControl,
  type SegmentedOption,
} from "../../components/SegmentedControl";
import { EditorField, inputClassName } from "./profileFieldControls";
import { profileFilterKindIcon } from "./profileFieldIcons";
import { ProfileFieldFilterPreview } from "./profileFieldPreview";
import {
  inferredFilterKind,
  patchColumnFilter,
  PROFILE_FILTER_DEFAULT_LIMIT,
  PROFILE_FILTER_KIND_OPTIONS,
  PROFILE_FILTER_MAX_LIMIT,
  type Patch,
  type ProfileColumn,
  type ProfileColumnFilter,
} from "../wizard/profileWizardModel";

type FilterState = "auto" | "off" | string;

type ValuesMode = "lookup" | "static";

/** What the values-source choice remembers for one field: the mode chosen, and
 *  the settings of the mode that is not in the draft. */
type ValuesMemory = {
  name: string;
  chosen?: ValuesMode;
  options?: string[] | undefined;
  lookup?: boolean | undefined;
  limit?: number | undefined;
};

const VALUES_SEGMENTS = [
  { id: "lookup", label: "Lookup", title: "Lookup", icon: <UiDatabase /> },
  { id: "static", label: "Static list", title: "Static list", icon: <UiListDashes /> },
] satisfies SegmentedOption<ValuesMode>[];

const FILTER_SEGMENTS = [
  { value: "auto", label: "Auto", icon: <UiMagicWand /> },
  { value: "off", label: "Off", icon: <UiProhibit /> },
  ...PROFILE_FILTER_KIND_OPTIONS.filter(
    (option) => option.value !== "none",
  ).map((option) => ({
    ...option,
    icon: profileFilterKindIcon(option.value),
  })),
] as const;

export function ProfileFieldFilterEditor({
  field,
  columns,
  onChange,
}: {
  field: ProfileColumn;
  columns: 1 | 2;
  onChange: (patch: Patch<ProfileColumn>) => void;
}) {
  const filter = field.filter ?? {};
  const state: FilterState =
    filter.disabled || filter.kind === "none" ? "off" : filter.kind || "auto";
  const effectiveKind = state === "auto" ? inferredFilterKind(field) : state;
  const enabled = state !== "off" && effectiveKind !== "none";
  const picksFromAList = selectsValues(effectiveKind);
  const supportsMultiple = picksFromAList || effectiveKind === "exact";
  const wide = columns === 2 ? "sm:col-span-2" : "";

  // Where the values come from is exactly one of two things, and the draft only
  // ever carries the chosen one: listed options make the server stop asking the
  // backend (so a lookup or limit beside them would do nothing), and no options
  // means it asks. What the author chose but the draft cannot hold yet — Static
  // list with no values typed — and the other mode's settings are kept here, for
  // this field, so switching back restores them. They do not survive selecting
  // another field.
  const [kept, setKept] = useState<ValuesMemory>({ name: field.name });
  const memory = kept.name === field.name ? kept : { name: field.name };
  const remember = (patch: Partial<ValuesMemory>) =>
    setKept({ ...memory, ...patch });
  const mode: ValuesMode | undefined =
    (filter.options?.length ?? 0) > 0
      ? "static"
      : (memory.chosen ?? (filter.lookup === false ? undefined : "lookup"));

  const set = (patch: Patch<ProfileColumnFilter>) =>
    onChange({ filter: patchColumnFilter(field.filter, patch) });
  const selectMode = (next: ValuesMode) => {
    if (next === mode) return;
    if (next === "static") {
      remember({ chosen: next, lookup: filter.lookup, limit: filter.limit });
      set({ options: memory.options, lookup: undefined, limit: undefined });
      return;
    }
    remember({ chosen: next, options: filter.options });
    // Lookup off is neither mode, so choosing Lookup is what clears it.
    set({
      options: undefined,
      lookup: memory.lookup === false ? undefined : memory.lookup,
      limit: memory.limit,
    });
  };
  const selectState = (next: FilterState) => {
    setKept({ name: field.name });
    if (next === "off") {
      set({
        disabled: true,
        kind: filter.kind === "none" ? undefined : filter.kind,
      });
      return;
    }
    const kind = next === "auto" ? inferredFilterKind(field) : next;
    const selected = patchColumnFilter(filter, {
      disabled: undefined,
      kind: next === "auto" ? undefined : next,
    });
    onChange({ filter: filterForKind(selected, kind) });
  };

  return (
    <section className={`grid gap-4 ${wide}`} aria-label="Filtering">
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">Filter type</span>
        <SegmentedControl
          aria-label="Filter type"
          size="sm"
          wrap
          value={state}
          onChange={selectState}
          options={FILTER_SEGMENTS.map((segment) => ({
            id: segment.value,
            label: segment.label,
            title: segment.label,
            icon: <span className="inline-flex text-[15px]">{segment.icon}</span>,
          }))}
        />
        <span className="text-xs text-muted-foreground">
          Auto derives the control from the data type; choose a type to override it.
        </span>
      </div>

      {enabled && (picksFromAList || supportsMultiple) ? (
        <div className={`grid gap-4 ${columns === 2 ? "sm:grid-cols-2" : ""}`}>
          {picksFromAList ? (
            <>
              <div className={`grid gap-1.5 ${wide}`}>
                <span className="text-sm font-medium">Values from</span>
                <SegmentedControl<ValuesMode | "typed">
                  aria-label="Values from"
                  size="sm"
                  // "typed" matches no segment: lookup is off and nothing is
                  // listed, which is neither mode, so none is selected for it.
                  value={mode ?? "typed"}
                  onChange={(target) => {
                    if (target !== "typed") selectMode(target);
                  }}
                  options={VALUES_SEGMENTS}
                />
                {mode === undefined ? (
                  <span className="text-xs text-muted-foreground">
                    Values are typed rather than picked (lookup is off). Choose
                    Lookup or Static list.
                  </span>
                ) : null}
              </div>
              {mode === "static" ? (
                <div className={wide}>
                  <EditorField
                    label="Values"
                    icon={<UiListDashes />}
                    help="Comma-separated values the control offers; the backend is not asked."
                  >
                    <input
                      aria-label="Values"
                      value={(filter.options ?? []).join(", ")}
                      className={inputClassName}
                      placeholder="prod, staging, dev"
                      onChange={(event) => {
                        remember({ chosen: "static" });
                        set({ options: parseFilterOptions(event.target.value) });
                      }}
                    />
                  </EditorField>
                </div>
              ) : null}
              {mode === "lookup" ? (
                <EditorField
                  label="Values offered"
                  icon={<UiListOrdered />}
                  help={`How many distinct values the control lists before the rest have to be typed. Blank uses ${PROFILE_FILTER_DEFAULT_LIMIT}.`}
                >
                  <input
                    aria-label="Values offered"
                    type="number"
                    min={1}
                    max={PROFILE_FILTER_MAX_LIMIT}
                    value={filter.limit ?? ""}
                    className={inputClassName}
                    placeholder={String(PROFILE_FILTER_DEFAULT_LIMIT)}
                    onChange={(event) =>
                      set({
                        limit: event.target.value
                          ? Number(event.target.value)
                          : undefined,
                      })
                    }
                  />
                </EditorField>
              ) : null}
            </>
          ) : null}
          {supportsMultiple ? (
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={filter.multi ?? true}
                onChange={(event) => set({ multi: event.target.checked })}
              />
              <UiListChecks className="text-[15px] text-muted-foreground" />
              Allow several values at once
            </label>
          ) : null}
        </div>
      ) : null}
      <ProfileFieldFilterPreview field={field} />
    </section>
  );
}

/** Whether kind picks values from a list — values, or the patterns a value
 *  matches — and so takes options, a lookup and several values at once.
 *  Mirrors query.ColumnFilterKind.selectsValues. */
function selectsValues(kind: string): boolean {
  return kind === "terms" || kind === "match";
}

function filterForKind(
  filter: ProfileColumnFilter | undefined,
  kind: string,
): ProfileColumnFilter | undefined {
  if (selectsValues(kind)) return filter;
  if (kind === "exact") {
    return patchColumnFilter(filter, {
      options: undefined,
      lookup: undefined,
      limit: undefined,
    });
  }
  return patchColumnFilter(filter, {
    options: undefined,
    lookup: undefined,
    limit: undefined,
    multi: undefined,
  });
}

function parseFilterOptions(raw: string): string[] | undefined {
  const values = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return values.length ? values : undefined;
}
