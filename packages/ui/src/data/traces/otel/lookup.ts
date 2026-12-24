import { useState } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import type { MultiSelectOption } from "../../../components/MultiSelect";
import { attributeKey, searchParams, type Modes, type SearchValues, type SpanFilter } from "./api";
import { shortOperation } from "./query";

/** What one filter offers: services, operations, attributes, or the values of `attribute:<key>`. */
export type FilterOffer = {
  options: MultiSelectOption[];
  loading: boolean;
  error?: string;
  /** The server left some out: typing finds them. */
  truncated: boolean;
};

/** Finds what the trace filters offer, one filter at a time and only once it is opened. */
export type TraceLookup = {
  /** Where the values are looked up. Answers from another scope do not apply. */
  scope?: string;
  /** What `filter` of the span filter `group` offers, as far as it has been asked. */
  offer: (filter: string, group: number) => FilterOffer;
  /** Asks for it, unless what is known is still fresh. */
  open: (filter: string, group: number) => void;
  search: (filter: string, group: number, query: string) => Promise<MultiSelectOption[]>;
};

type LookupResponse = {
  filters: Record<string, { options?: Record<string, { plain?: string }>; counts?: Record<string, number>; truncated?: boolean }>;
  /** When the server's cached answer is worth asking for again. */
  refreshAfterMs: number;
};

/**
 * A wait this short is a load the server has already started: its answer is
 * asked for once more, so the open list catches up. Longer ones wait to be opened.
 */
const RELOADING_MS = 15_000;
const NOTHING: FilterOffer = { options: [], loading: false, truncated: false };

/** The request for a filter's values: the search it belongs to, less the page and what the user chose in it. */
export function lookupParams(values: SearchValues, filter: string, group: number, query = "", pinned: SearchValues = {}): string {
  const locked: SpanFilter = group === 0 ? pinned : {};
  const own = (filters: SpanFilter): SpanFilter => {
    if (filter === "services" || filter === "operations") return { ...filters, [filter]: locked[filter] };
    if (!filter.startsWith("attribute:")) return filters;
    const key = filter.slice("attribute:".length);
    return { ...filters, attributes: Object.fromEntries(Object.entries(filters.attributes ?? {}).filter(([expr]) => attributeKey(expr) !== key || Object.hasOwn(locked.attributes ?? {}, expr))) };
  };
  const { limit: _limit, offset: _offset, minSpans: _minSpans, and = [], ...search } = values;
  // The groups after the first do not narrow it, or each other.
  const scoped: SearchValues = group === 0 ? own(search) : { ...search, and: [own(and[group - 1] ?? {})] };
  const params = searchParams(scoped);
  params.set("__lookup", "filters");
  params.set("__lookup_filter", filter);
  if (group > 0) params.set("__group", "1");
  if (query) params.set("__lookup_q", query);
  return params.toString();
}

function optionsOf(filter: string, response: LookupResponse): MultiSelectOption[] {
  const { options = {}, counts = {} } = response.filters[filter] ?? {};
  return Object.entries(options)
    .map(([value, { plain }]) => {
      const text = plain ?? value;
      const label = filter === "operations" ? shortOperation(text) : text;
      return { value, label, ...(label === text ? {} : { description: text }), ...(counts[value] ? { count: counts[value] } : {}) };
    })
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.label.localeCompare(b.label));
}

/** The span filter group of an opened slot, `<group>/<filter>`. */
const groupOf = (slot: string): number => Number(slot.slice(0, slot.indexOf("/")));

/** Whether the search still has the filter of an opened slot. */
function isShown({ and = [], ...own }: SearchValues, slot: string): boolean {
  const group = groupOf(slot);
  const filter = slot.slice(slot.indexOf("/") + 1);
  const span: SpanFilter | undefined = group === 0 ? own : and[group - 1];
  if (!span) return false;
  return !filter.startsWith("attribute:") || Object.keys(span.attributes ?? {}).some((expr) => `attribute:${attributeKey(expr)}` === filter);
}

/**
 * The lookup of a trace search served at `baseUrl` (the tracequery contract), within what the page has `pinned`.
 * It needs a react-query `QueryClientProvider`.
 */
export function useTraceLookup(baseUrl: string, values: SearchValues, pinned?: SearchValues): TraceLookup {
  const client = useQueryClient();
  const scope = JSON.stringify([baseUrl, values.source, values.run, values.index, values.format]);
  // Each opened filter, with the request it was opened for: a search that moves
  // on asks again when the filter is next opened, not on every change.
  const [opened, setOpened] = useState<Record<string, { scope: string; filter: string; params: string }>>({});
  // What the page pins bounds every answer, so changing it asks again for what is already open.
  const pins = JSON.stringify(pinned ?? {});
  const [openedPins, setOpenedPins] = useState(pins);
  if (openedPins !== pins) {
    setOpenedPins(pins);
    setOpened(Object.fromEntries(Object.entries(opened)
      .filter(([slot, entry]) => entry.scope === scope && isShown(values, slot))
      .map(([slot, entry]) => [slot, { ...entry, params: lookupParams(values, entry.filter, groupOf(slot), "", pinned) }])));
  }
  const request = (params: string) => ({
    queryKey: ["otel-trace-lookup", baseUrl, params] as const,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const response = await fetch(`${baseUrl}?${params}`, { signal });
      if (!response.ok) throw new Error((await response.text()).trim() || `${response.status} ${response.statusText}`.trim());
      const body = (await response.json()) as Partial<LookupResponse>;
      if (!body.filters?.[new URLSearchParams(params).get("__lookup_filter")!]) throw new Error("This server does not offer filter values; type one instead");
      return body as LookupResponse;
    },
    staleTime: (query: { state: { data?: LookupResponse | undefined } }) => query.state.data?.refreshAfterMs ?? 0,
    retry: false,
  });
  const slots = Object.keys(opened).filter((slot) => opened[slot]!.scope === scope && isShown(values, slot));
  const results = useQueries({
    queries: slots.map((slot) => ({
      ...request(opened[slot]!.params),
      refetchOnWindowFocus: false,
      refetchInterval: (query: { state: { data?: LookupResponse | undefined; status: string } }) => {
        const wait = query.state.status === "error" ? 0 : (query.state.data?.refreshAfterMs ?? 0);
        return wait > 0 && wait <= RELOADING_MS ? wait : false;
      },
    })),
  });
  const offers: Record<string, FilterOffer> = {};
  slots.forEach((slot, index) => {
    const { data, isPending, error } = results[index]!;
    const { filter } = opened[slot]!;
    offers[slot] = {
      options: data ? optionsOf(filter, data) : [], loading: isPending, truncated: data?.filters[filter]?.truncated ?? false,
      ...(error ? { error: error.message } : {}),
    };
  });
  return {
    scope: `${scope}${pins}`,
    offer: (filter, group) => offers[`${group}/${filter}`] ?? NOTHING,
    open: (filter, group) => {
      const slot = `${group}/${filter}`;
      const params = lookupParams(values, filter, group, "", pinned);
      if (opened[slot]?.params !== params || opened[slot].scope !== scope) setOpened((current) => ({ ...current, [slot]: { scope, filter, params } }));
      else void client.refetchQueries({ queryKey: request(params).queryKey, stale: true });
    },
    search: async (filter, group, query) => optionsOf(filter, await client.fetchQuery(request(lookupParams(values, filter, group, query, pinned)))),
  };
}

/** The options with those selected but not offered kept among them. */
export function withSelected(options: MultiSelectOption[], selected: Modes): MultiSelectOption[] {
  const offered = new Set(options.map((option) => option.value));
  return [...options, ...Object.keys(selected).filter((value) => !offered.has(value)).map((value) => ({ value, label: value }))];
}
