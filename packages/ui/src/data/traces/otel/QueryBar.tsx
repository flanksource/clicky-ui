import type { ReactNode } from "react";
import { RECEIVER_RUN, sourceChoice } from "./source";
import { FilterBar, type FilterBarFilter, type FilterBarMultiFilter, type FilterTreeNode } from "../../../components";
import type { ModeFilter, Modes, SearchResult, SearchValues, Source } from "./api";
import { durationOf, durationRequest, MULTI_SPAN, rangeOf, shortOperation, windowOf } from "./query";

function chooseSource(choice: string): SearchValues {
  if (choice === "received") return { source: "records", run: RECEIVER_RUN, index: undefined, format: undefined };
  return { source: choice, run: undefined, index: undefined, format: undefined };
}

/** Options for a filter, keeping its selected values listed while the result that suggests them loads. */
function withSelected(options: { value: string; label: string; description?: string }[], selected: Modes | undefined) {
  const listed = new Set(options.map(option => option.value));
  return [...options, ...Object.keys(selected ?? {}).filter(value => !listed.has(value)).map(value => ({ value, label: value }))];
}

/** The attribute an expression names: `key`, `key=value` and `key=prefix*` all name `key`. */
const attributeKey = (expr: string) => expr.split("=", 1)[0]!.trim();

/** The suggested attributes as a tree of keys, each holding its values; a key selects its presence. Promoted keys have their own fields instead. */
function attributeTree(suggested: SearchResult["attributes"], promoted: ReadonlySet<string>): FilterTreeNode[] {
  const values = new Map<string, FilterTreeNode[]>();
  for (const { value: expr, count } of suggested) {
    const key = attributeKey(expr);
    if (promoted.has(key)) continue;
    const children = values.get(key) ?? [];
    values.set(key, children);
    if (expr !== key) children.push({ key: expr, label: expr.slice(key.length + 1), description: `${count} traces` });
  }
  return [...values].sort(([a], [b]) => a.localeCompare(b)).map(([key, children]) => ({ key, label: key, description: "Has this attribute", children }));
}

/** One line of trace filters: source, services, root operations, attributes, status, duration, span count and the time window. Any filter change returns to the first page. */
export function QueryBar({ value, onChange: change, onError, sources, runs, result, allowRecords = true, trailing, pinned = {} }: {
  value: SearchValues;
  onChange: (next: Partial<SearchValues>) => void;
  onError: (message: string) => void;
  sources: Source[];
  runs: string[];
  result?: SearchResult;
  allowRecords?: boolean;
  /** Rendered beside the time window, such as the in-flight search's timer. */
  trailing?: ReactNode;
  /** Filter entries the page fixes: shown among the selected values, but every change keeps them. */
  pinned?: SearchValues;
}) {
  const onChange = (next: Partial<SearchValues>) => change({ ...next, offset: undefined });
  const choice = sourceChoice(value);
  const connection = sources.find(source => source.id === value.source && source.id !== "records");
  const multi = (key: ModeFilter, label: string, options: { value: string; label: string; description?: string }[], extra: Partial<FilterBarMultiFilter> = {}): FilterBarMultiFilter => {
    const locked = pinned[key] ?? {};
    const selected = { ...value[key], ...locked };
    return {
      ...extra, key, kind: "multi", label, value: selected, onChange: next => onChange({ [key]: { ...next, ...locked } }),
      options: withSelected(options, selected).map(option => Object.hasOwn(locked, option.value) ? { ...option, disabled: true, description: "Pinned by this page" } : option),
    };
  };
  // Every chosen attribute key has its own field; the tree offers the rest. FilterBar applies staged
  // fields one onChange at a time within a render, so they all edit this one running copy.
  const attributeFilters = (): FilterBarFilter[] => {
    const locked = pinned.attributes ?? {};
    let current: Modes = { ...value.attributes, ...locked };
    const suggested = result?.attributes ?? [];
    const promoted = [...new Set(Object.keys(current).map(attributeKey))];
    const tree: FilterBarFilter = {
      key: "attributes", kind: "tree", label: "Attributes", value: {}, nodes: attributeTree(suggested, new Set(promoted)),
      description: "Any span's attribute: a key matches its presence, a value matches exactly. A chosen attribute gets its own field.",
      onChange: next => {
        current = { ...current, ...next };
        onChange({ attributes: current });
      },
    };
    return [tree, ...promoted.map((key): FilterBarFilter => {
      const ownEntries = (modes: Modes) => Object.fromEntries(Object.entries(modes).filter(([expr]) => attributeKey(expr) === key));
      const selected = ownEntries(current);
      const options = [
        { value: key, label: "any value", description: "Has this attribute" },
        ...suggested.filter(({ value: expr }) => expr !== key && attributeKey(expr) === key)
          .map(({ value: expr, count }) => ({ value: expr, label: expr.slice(key.length + 1), description: `${count} traces` })),
      ];
      return {
        key: `attribute:${key}`, kind: "multi", label: key, value: selected, allowCustomValue: true, placeholder: "value or prefix*",
        options: withSelected(options, selected).map(option => Object.hasOwn(locked, option.value) ? { ...option, disabled: true, description: "Pinned by this page" } : option),
        onChange: next => {
          const typed = Object.entries(next).map(([expr, mode]) => [expr === key || expr.startsWith(`${key}=`) ? expr : `${key}=${expr}`, mode] as const);
          const others = Object.fromEntries(Object.entries(current).filter(([expr]) => attributeKey(expr) !== key));
          current = { ...others, ...Object.fromEntries(typed), ...ownEntries(locked) };
          onChange({ attributes: current });
        },
      };
    })];
  };
  const filters: FilterBarFilter[] = [
    {
      key: "source", kind: "enum", label: "Source", required: true, value: choice, onChange: next => onChange(chooseSource(next)),
      options: [
        ...(runs.includes(RECEIVER_RUN) ? [{ value: "received", label: "Received" }] : []),
        ...(allowRecords ? [{ value: "records", label: "Recorded" }] : []),
        ...sources.filter(source => source.id !== "records").map(source => ({ value: source.id, label: source.name })),
      ],
    },
    multi("services", "Service", (result?.services ?? []).map(service => ({ value: service, label: service }))),
    multi("operations", "Root operation", (result?.rootOperations ?? []).map(({ operation }) => ({
      value: operation, label: shortOperation(operation), ...(operation !== shortOperation(operation) ? { description: operation } : {}),
    }))),
    ...attributeFilters(),
    multi("statuses", "Status", [{ value: "ok", label: "OK" }, { value: "error", label: "Error" }]),
    { key: "duration", kind: "duration", label: "Duration", value: durationOf(value), onChange: next => onChange(durationRequest(next)), unit: "ms" },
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
  );
}
