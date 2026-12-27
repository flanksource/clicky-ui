import type { JsonSchemaObject } from "../../../components";
import { durationOf } from "./query";

export type Span = {
  traceId: string;
  spanId: string;
  parentId?: string;
  service: string;
  operation: string;
  kind?: string;
  startedAt: string;
  durationMs: number;
  status: string;
  attributes?: Record<string, unknown>;
  resource?: Record<string, unknown>;
  otlp?: Record<string, unknown>;
};
export type Summary = {
  traceId: string;
  service: string;
  operation: string;
  startedAt: string;
  durationMs: number;
  spanCount: number;
  errors: number;
  services: string[];
  /** The AI conversation (gen_ai.conversation.id) the trace runs in, if any. */
  session?: string;
  /** The root span's instrumentation scope. */
  scope?: string;
  /** The root span's scalar span attributes, as text. */
  tags?: Record<string, string>;
  /** The root span's scalar resource (process) attributes, as text. */
  processTags?: Record<string, string>;
};
export interface Trace {
  summary: Summary;
  spans: Span[];
  missingParents: string[];
}
export interface SearchResult {
  traces: Summary[];
  total: number;
  /** At least `total` traces match: the search stopped once its page was full. */
  totalIsMinimum?: boolean;
  /** When the search was made: another page of it is asked for with the same. Absent from a server that cannot continue one. */
  asOf?: string;
  nextToken?: string;
}
export interface Source {
  id: string;
  name: string;
  type: string;
}
/** A filter's values, each included or excluded (tracequery.Modes). */
export type Modes = Record<string, "include" | "exclude">;
export const MODE_FILTERS = ["services", "operations", "statuses", "attributes"] as const;
export type ModeFilter = (typeof MODE_FILTERS)[number];
/** What one span meets, all of it at once (tracequery.SpanFilter). */
export type SpanFilter = {
  services?: Modes | undefined;
  operations?: Modes | undefined;
  statuses?: Modes | undefined;
  /** key, key=value or a value with * wildcards. */
  attributes?: Modes | undefined;
  minDuration?: string | undefined;
  maxDuration?: string | undefined;
};
/** The attribute an expression names: `key`, `key=value` and `key=prefix*` all name `key`. */
export const attributeKey = (expr: string) => expr.split("=", 1)[0]!.trim();
export type SearchValues = Record<string, unknown> & SpanFilter & {
  source?: string | undefined;
  run?: string | undefined;
  index?: string | undefined;
  format?: string | undefined;
  /** Further filters, each met by a span of the trace: the same one as the others or another. */
  and?: SpanFilter[] | undefined;
  minSpans?: number | undefined;
  traceId?: string | undefined;
  lookback?: string | undefined;
  from?: string | undefined;
  until?: string | undefined;
  limit?: number | undefined;
  /** Snapshot time for downloads. */
  asOf?: string | undefined;
};
/** The start of a new search. */
export const NEW_SEARCH = { asOf: undefined } satisfies SearchValues;
export interface SearchForm {
  schema: JsonSchemaObject;
  defaults: SearchValues;
}
export function searchParams(value: SearchValues): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, item] of Object.entries(value))
    if (
      key !== "offset" && key !== "continuationToken" && item !== undefined && item !== null && item !== "" &&
      !(typeof item === "object" && Object.keys(item).length === 0)
    )
      params.set(
        key,
        typeof item === "object" ? JSON.stringify(item) : String(item),
      );
  return params;
}

function parseModes(key: string, text: string): Modes {
  return modesOf(key, JSON.parse(text));
}

function modesOf(key: string, value: unknown): Modes {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.values(value).some(mode => mode !== "include" && mode !== "exclude"))
    throw new Error(`${key} must be a JSON object of values to include or exclude`);
  return value as Modes;
}

function parseSpanFilters(text: string): SpanFilter[] {
  const value: unknown = JSON.parse(text);
  if (!Array.isArray(value)) throw new Error("and must be a JSON array of span filters");
  return value.map((filter: unknown) => {
    if (!filter || typeof filter !== "object") throw new Error("and must hold span filters");
    for (const [key, item] of Object.entries(filter)) {
      if ((MODE_FILTERS as readonly string[]).includes(key)) modesOf(key, item);
      else if ((key !== "minDuration" && key !== "maxDuration") || typeof item !== "string") throw new Error(`and holds an unknown span filter ${JSON.stringify(key)}`);
    }
    // Throws on a bound its control cannot show.
    durationOf(filter as SpanFilter);
    return filter as SpanFilter;
  });
}

export function readSearchValues(params: URLSearchParams = new URLSearchParams(window.location.search)): SearchValues {
  const result: SearchValues = {};
  for (const [key, value] of params) {
    if (key === "span" || key === "offset" || key === "continuationToken") continue;
    if ((MODE_FILTERS as readonly string[]).includes(key)) result[key] = parseModes(key, value);
    else if (key === "and") result.and = parseSpanFilters(value);
    else if (key === "limit" || key === "minSpans") {
      if (!/^\d+$/.test(value)) throw new Error(`${key} must be a whole number, not ${JSON.stringify(value)}`);
      result[key] = Number(value);
    } else result[key] = value;
  }
  durationOf(result);
  return result;
}

export const duration = (ms: number) =>
  ms >= 1000
    ? `${(ms / 1000).toFixed(2)} s`
    : ms >= 10
      ? `${ms.toFixed(0)} ms`
      : ms >= 1
        ? `${ms.toFixed(1)} ms`
        : `${(ms * 1000).toFixed(0)} µs`;
