import { useState, type ReactNode } from "react";
import { RECEIVER_RUN, sourceChoice } from "./source";
import { Button, FilterBar, type FilterBarFilter, type FilterBarMultiFilter } from "../../../components";
import type { MultiSelectOption } from "../../../components/MultiSelect";
import { UiClose } from "../../../icons";
import { attributeKey, type ModeFilter, type Modes, type SearchValues, type Source, type SpanFilter } from "./api";
import { withSelected, type TraceLookup } from "./lookup";
import { durationOf, durationRequest, MULTI_SPAN, rangeOf, windowOf } from "./query";

/** The server's limit on further span filters. */
const MAX_AND = 3;

function chooseSource(choice: string): SearchValues {
  if (choice === "received") return { source: "records", run: RECEIVER_RUN, index: undefined, format: undefined };
  return { source: choice, run: undefined, index: undefined, format: undefined };
}

const NO_LOOKUP: TraceLookup = { offer: () => ({ options: [], loading: false, truncated: false }), open: () => {}, search: () => Promise.resolve([]) };

/** The filters of one span: they all match on the same one. */
function spanFilters({ value, pinned, group, lookup, onChange }: {
  value: SpanFilter; pinned: SpanFilter; group: number; lookup: TraceLookup; onChange: (next: SpanFilter) => void;
}): FilterBarFilter[] {
  const lock = (options: MultiSelectOption[], selected: Modes, locked: Modes) => withSelected(options, selected)
    .map(option => Object.hasOwn(locked, option.value) ? { ...option, disabled: true, description: "Pinned by this page" } : option);
  const onDemand = (filter: string): Partial<FilterBarMultiFilter> & { options: MultiSelectOption[] } => {
    const { options, loading, error, truncated } = lookup.offer(filter, group);
    return {
      options, loading, truncated, allowCustomValue: true, ...(error ? { error } : {}), ...(lookup.scope !== undefined ? { searchScope: lookup.scope } : {}),
      onOpen: () => lookup.open(filter, group), onSearch: query => lookup.search(filter, group, query),
    };
  };
  const multi = (key: ModeFilter, label: string, extra: Partial<FilterBarMultiFilter> & { options: MultiSelectOption[] }): FilterBarMultiFilter => {
    const locked = pinned[key] ?? {};
    const selected = { ...value[key], ...locked };
    return { ...extra, key, kind: "multi", label, value: selected, onChange: next => onChange({ [key]: { ...next, ...locked } }), options: lock(extra.options, selected, locked) };
  };
  // Every chosen attribute has its own field; the first one offers the rest. FilterBar applies staged
  // fields one onChange at a time within a render, so they all edit this one running copy.
  const locked = pinned.attributes ?? {};
  let current: Modes = { ...value.attributes, ...locked };
  const chosen = new Set(Object.keys(current).map(attributeKey));
  const unchosen = (options: MultiSelectOption[]) => options.filter(option => !chosen.has(option.value));
  const names = onDemand("attributes");
  const attributes: FilterBarFilter[] = [{
    ...names, key: "attributes", kind: "multi", transient: true, label: "Attributes", value: {}, placeholder: "name or name=value",
    description: "Pick an attribute to require it; its own field then takes values.",
    options: unchosen(names.options), onSearch: query => lookup.search("attributes", group, query).then(unchosen),
    onChange: next => {
      current = { ...current, ...next };
      onChange({ attributes: current });
    },
  }, ...[...chosen].map((key): FilterBarFilter => {
    const ownEntries = (modes: Modes) => Object.fromEntries(Object.entries(modes).filter(([expr]) => attributeKey(expr) === key));
    const values = onDemand(`attribute:${key}`);
    const selected = ownEntries(current);
    return {
      ...values, key: `attribute:${key}`, kind: "multi", label: key, value: selected, placeholder: "value or prefix*",
      options: lock([{ value: key, label: "any value", description: "Has this attribute" }, ...values.options], selected, locked)
        .map(option => option.label === option.value && option.value.startsWith(`${key}=`) ? { ...option, label: option.value.slice(key.length + 1) } : option),
      onChange: next => {
        const typed = Object.entries(next).map(([expr, mode]) => [expr === key || expr.startsWith(`${key}=`) ? expr : `${key}=${expr}`, mode] as const);
        const others = Object.fromEntries(Object.entries(current).filter(([expr]) => attributeKey(expr) !== key));
        current = { ...others, ...Object.fromEntries(typed), ...ownEntries(locked) };
        onChange({ attributes: current });
      },
    };
  })];
  return [
    multi("services", "Service", onDemand("services")),
    multi("operations", "Operation", onDemand("operations")),
    ...attributes,
    multi("statuses", "Status", { options: [{ value: "ok", label: "OK" }, { value: "error", label: "Error" }] }),
    { key: "duration", kind: "duration", label: "Span duration", value: durationOf(value), onChange: next => onChange(durationRequest(next)), unit: "ms" },
  ];
}

/**
 * Changes to one rendering of the search. FilterBar applies staged fields one onChange at a time within a render, so
 * each change carries the ones before it: the host has not rendered them back yet.
 */
function changesTo(value: SearchValues, change: (next: Partial<SearchValues>) => void) {
  let pending: Partial<SearchValues> = {};
  let and = value.and ?? [];
  const onChange = (next: Partial<SearchValues>) => {
    pending = { ...pending, ...next };
    change({ ...pending, offset: undefined });
  };
  const setSpans = (next: SpanFilter[]) => {
    and = next;
    onChange({ and });
  };
  return {
    onChange,
    addSpan: () => change({ ...pending, and: [...and, {}] }),
    changeSpan: (index: number, next: SpanFilter) => setSpans(and.map((filter, at) => at === index ? { ...filter, ...next } : filter)),
    removeSpan: (index: number) => setSpans(and.filter((_, at) => at !== index)),
  };
}

/** A key for each of length rows: those in keys, then unused ones. */
function rowKeys(keys: number[], length: number): number[] {
  const next = Math.max(-1, ...keys) + 1;
  return Array.from({ length }, (_, index) => keys[index] ?? next + index);
}

/**
 * One line of trace filters: source, what a span of the trace meets, span count and the time window, then a line for
 * each further span the trace must have. Any filter change returns to the first page.
 */
export function QueryBar({ value, onChange: change, onError, sources, runs, lookup = NO_LOOKUP, allowRecords = true, trailing, pinned = {}, hideSource = false }: {
  value: SearchValues;
  onChange: (next: Partial<SearchValues>) => void;
  onError: (message: string) => void;
  sources: Source[];
  hideSource?: boolean;
  runs: string[];
  /** Finds what the filters offer; without it they take typed values. */
  lookup?: TraceLookup;
  allowRecords?: boolean;
  /** Rendered beside the time window, such as the in-flight search's timer. */
  trailing?: ReactNode;
  /** Filter entries the page fixes: shown among the selected values, but every change keeps them. */
  pinned?: SearchValues;
}) {
  const { onChange, addSpan, changeSpan, removeSpan } = changesTo(value, change);
  const choice = sourceChoice(value);
  const connection = sources.find(source => source.id === value.source && source.id !== "records");
  const and = value.and ?? [];
  // A row's fields hold edits not yet applied, so a row keeps its key when one above it is removed.
  const [keptKeys, setKeptKeys] = useState<number[]>([]);
  const keys = rowKeys(keptKeys, and.length);
  const filters: FilterBarFilter[] = [
    ...(hideSource ? [] : [{
      key: "source", kind: "enum" as const, label: "Source", required: true, value: choice, onChange: next => onChange(chooseSource(next)),
      options: [
        ...(runs.includes(RECEIVER_RUN) ? [{ value: "received", label: "Received" }] : []),
        ...(allowRecords ? [{ value: "records", label: "Recorded" }] : []),
        ...sources.filter(source => source.id !== "records").map(source => ({ value: source.id, label: source.name })),
      ],
    } satisfies FilterBarFilter]),
    ...spanFilters({ value, pinned, group: 0, lookup, onChange }),
    { key: "hide-single", kind: "boolean", label: "Hide single-span traces", value: (value.minSpans ?? 0) >= MULTI_SPAN, onChange: hide => onChange({ minSpans: hide ? MULTI_SPAN : undefined }) },
  ];
  if (choice === "records") filters.push({
    key: "run", kind: "enum", label: "Run", value: value.run ?? "", onChange: run => onChange({ run: run || undefined }),
    options: [{ value: "", label: "Every run" }, ...runs.filter(run => run !== RECEIVER_RUN).map(run => ({ value: run }))],
  });
  if (connection) filters.push(
    { key: "index", kind: "text", label: "Index", value: value.index ?? "", onChange: index => onChange({ index: index || undefined }), placement: "overflow" },
    { key: "format", kind: "enum", label: "Document format", value: value.format ?? "", onChange: format => onChange({ format: format || undefined }), options: [{ value: "", label: "Connection default" }, { value: "flat" }, { value: "jaeger" }], placement: "overflow" },
  );
  const range = rangeOf(value);
  return (
    <div className="flex min-w-0 flex-col gap-2">
    <FilterBar
      filters={filters}
      trailing={trailing}
      timeRange={{
        from: range.from, to: range.to, timeEnabled: true, emptyLabel: "Last hour",
        onApply: (from, to) => {
          try {
            onChange(windowOf(from, to, Date.now()));
          } catch (error) {
            onError(error instanceof Error ? error.message : String(error));
          }
        },
      }}
    />
    {and.map((filter, index) => (
      <div key={keys[index]} role="group" aria-label={`And span ${index + 2}`} className="flex min-w-0 items-start gap-2 border-l-2 border-border pl-3">
        <span className="flex h-7 shrink-0 items-center text-xs text-muted-foreground">and a span with</span>
        <div className="min-w-0 flex-1">
          <FilterBar filters={spanFilters({ value: filter, pinned: {}, group: index + 1, lookup, onChange: next => changeSpan(index, next) })} />
        </div>
        <Button size="sm" variant="ghost" aria-label={`Remove span ${index + 2}`} onClick={() => {
          setKeptKeys(keys.filter((_, at) => at !== index));
          removeSpan(index);
        }}><UiClose className="size-3.5" aria-hidden /></Button>
      </div>
    ))}
    {and.length < MAX_AND && <div><Button size="sm" variant="ghost" className="text-xs text-muted-foreground" onClick={addSpan}>And another span…</Button></div>}
    </div>
  );
}
