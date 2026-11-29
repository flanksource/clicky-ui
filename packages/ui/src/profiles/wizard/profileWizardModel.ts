import type { JsonSchemaObject } from "../../components/json-schema-form-types";
import { profileSchema } from "../profileApi";
import type { ProfileRowLimits } from "../connections/connectionBrowserModel";
import type { EsSearch } from "../elasticsearch/esQueryBuilderModel";

/** How a column is filtered at the backend; every field overrides an inference
 *  the server would otherwise make from the column itself. */
export type ProfileColumnFilter = {
  /** Backend field the selection applies to; blank infers it from the column. */
  field?: string;
  /** Nested mapping containing the backend field. */
  nested?: string;
  /** Constants that pin the matching nested entry. */
  where?: Record<string, string>;
  /** terms, range, time, boolean, text or none; blank infers it from the type. */
  kind?: string;
  /** Enumerated values, replacing the backend lookup. */
  options?: string[];
  /** Ask the backend for this field's distinct values. */
  lookup?: boolean;
  /** How many of those values the control offers before the rest are typed for. */
  limit?: number;
  /** Allow several values at once. */
  multi?: boolean;
  /** Offer no filter while keeping the column rendered. */
  disabled?: boolean;
};

/**
 * A patch of T: every key optional, and explicitly settable to `undefined` to
 * clear it.
 *
 * Not Partial<T>. Under `exactOptionalPropertyTypes` an optional key may be
 * absent but not present-and-undefined, and "clear this field" — which is what
 * every editor control sends when its input goes empty — is precisely a present
 * `undefined`. The patch appliers drop those keys; the type has to permit them.
 */
export type Patch<T> = { [K in keyof T]?: T[K] | undefined };

/**
 * Applies a patch, removing the keys it clears instead of leaving them present
 * and undefined.
 *
 * Spreading a patch would keep them, and these objects are serialized to the
 * server, where a present `field: undefined` is a key to interpret rather than
 * an absent one.
 */
export function applyPatch<T extends object>(value: T, patch: Patch<T>): T {
  const next = { ...value };
  for (const [key, entry] of Object.entries(patch)) {
    if (entry === undefined) delete next[key as keyof T];
    else next[key as keyof T] = entry as T[keyof T];
  }
  return next;
}

export type ProfileColumn = {
  name: string;
  source?: string;
  label?: string;
  type?: string;
  kind?: string;
  format?: string;
  unit?: string;
  width?: number;
  cel?: string;
  /** Path computing the value, rooted at the row or at `source` when set. */
  jsonpath?: string;
  hidden?: boolean;
  filter?: ProfileColumnFilter;
  [key: string]: unknown;
};

export type ProfileProvider = {
  type?: string;
  connection?: string;
  options?: Record<string, unknown>;
  [key: string]: unknown;
};

/** The parameter types the profile schema accepts. */
export type ParamDraftType =
  | "string"
  | "number"
  | "boolean"
  | "date"
  | "datetime"
  | "duration"
  | "enum"
  | "list";

/** filter, limit, offset, time-from or time-to; empty behaves as filter. */
export type ParamDraftRole =
  | "filter"
  | "limit"
  | "offset"
  | "time-from"
  | "time-to";

export type ParamDraft = {
  name?: string | undefined;
  label?: string | undefined;
  type?: ParamDraftType | undefined;
  role?: ParamDraftRole | undefined;
  default?: unknown | undefined;
  options?: string[] | undefined;
  required?: boolean | undefined;
  description?: string | undefined;
  /** Value rewrite; {value} is the supplied value. */
  template?: string | undefined;
  /** Backend field a list parameter filters on. Setting it lets a value be
   *  excluded as well as included; it requires an OpenSearch-backed provider. */
  field?: string | undefined;
};

/** PARAM_TYPES_WITH_OPTIONS are the types whose values come from a fixed set, so
 *  the editor offers an options picker for them. */
export const PARAM_TYPES_WITH_OPTIONS: ParamDraftType[] = ["enum", "list"];

export function paramHasOptions(param: ParamDraft): boolean {
  return (
    param.type !== undefined && PARAM_TYPES_WITH_OPTIONS.includes(param.type)
  );
}

export type ProfileWizardDraft = Record<string, unknown> & {
  namespace?: string | undefined;
  profile?: string | undefined;
  /** Overrides the sidebar/picker glyph the provider type would otherwise give. */
  icon?: string | undefined;
  provider?: ProfileProvider | undefined;
  query?: string | undefined;
  search?: EsSearch | undefined;
  columns?: ProfileColumn[] | undefined;
  /** The inputs a run binds — by name in the query, the provider options or the
   *  connection. The query workspace previews against their defaults. */
  params?: ParamDraft[] | undefined;
  /** The row caps this profile sets for itself; unset ones take their default. */
  limits?: ProfileRowLimits | undefined;
};

/**
 * A profile that caps nothing carries no block at all, so the defaults are what
 * it inherits rather than what it froze at the moment it was edited. Both draft
 * hosts write the caps through this, so neither can leave an empty map behind.
 */
export function withProfileLimits<T extends ProfileWizardDraft>(
  draft: T,
  limits: ProfileRowLimits | undefined,
): T {
  const next = { ...draft };
  if (limits) next.limits = limits;
  else delete next.limits;
  return next;
}

export type ProfileFieldFilter = {
  query: string;
  type: string;
  selection: "all" | "selected" | "unselected";
};

export const PROFILE_COLUMN_FORMAT_OPTIONS = [
  { value: "date", label: "Date/time" },
  { value: "float", label: "Number" },
  { value: "duration", label: "Duration" },
  { value: "bytes", label: "Bytes" },
  { value: "currency", label: "Currency" },
] as const;

export const PROFILE_COLUMN_UNIT_OPTIONS = [
  { value: "none", label: "Compact count" },
  { value: "short", label: "Short number" },
  { value: "percent", label: "Percent (0-100)" },
  { value: "percentunit", label: "Percent (0-1)" },
  { value: "bytes", label: "Bytes (IEC)" },
  { value: "decbytes", label: "Bytes (SI)" },
  { value: "Bps", label: "Bytes/sec" },
  { value: "binBps", label: "Binary bytes/sec" },
  { value: "ns", label: "Nanoseconds" },
  { value: "us", label: "Microseconds" },
  { value: "ms", label: "Milliseconds" },
  { value: "s", label: "Seconds" },
] as const;

export const profileWizardSteps = [
  { id: "source", label: "Choose source", description: "Connection" },
  { id: "query", label: "Explore & sample", description: "Query" },
  { id: "fields", label: "Name & shape", description: "Fields" },
  { id: "review", label: "Review", description: "Save" },
] as const;

export function filterProfileFields(
  fields: ProfileColumn[],
  selectedNames: Set<string>,
  filter: ProfileFieldFilter,
): ProfileColumn[] {
  const query = filter.query.trim().toLowerCase();
  return fields.filter((field) => {
    const selected = selectedNames.has(field.name);
    if (filter.selection === "selected" && !selected) return false;
    if (filter.selection === "unselected" && selected) return false;
    if (filter.type && field.type !== filter.type) return false;
    if (!query) return true;
    return `${field.name} ${field.label ?? ""}`.toLowerCase().includes(query);
  });
}

/**
 * Every field the editors can show, each in its configured form. A discovered
 * field is a snapshot of what the source reported — the configured one carries
 * the user's edits, so it is the only version safe to render into a control or
 * to patch on top of.
 *
 * The configuration owns the order, because it is the order the profile renders
 * its columns in and the one the user drags rows into. A discovered field that
 * was never configured (not selected, or dropped from the profile) has no place
 * of its own, so it keeps the one it had: it is anchored just after whichever
 * configured field preceded it in the sample.
 */
export function availableProfileFields(
  discovered: ProfileColumn[],
  configured: ProfileColumn[],
): ProfileColumn[] {
  const configuredByName = new Map(
    configured.map((field) => [field.name, field]),
  );
  const configuredBySource = new Map(
    configured
      .filter((field) => field.source)
      .map((field) => [field.source as string, field]),
  );
  const ordered = [...configured];
  let anchor = 0;
  for (const field of discovered) {
    const match =
      configuredByName.get(field.name) ?? configuredBySource.get(field.name);
    if (match) {
      anchor = ordered.indexOf(match) + 1;
      continue;
    }
    ordered.splice(anchor, 0, field);
    anchor += 1;
  }
  return ordered;
}

/**
 * Moves the named column onto the target's position, shifting the columns
 * between them — the drop semantics the field grid's row drag needs. Columns
 * are addressed by name because a drag only ever carries the row's identity.
 * A name that is not configured has no position, so the order is returned
 * unchanged rather than guessed at.
 */
export function reorderProfileColumns(
  columns: ProfileColumn[],
  sourceName: string,
  targetName: string,
): ProfileColumn[] {
  const from = columns.findIndex((column) => column.name === sourceName);
  const to = columns.findIndex((column) => column.name === targetName);
  if (from < 0 || to < 0 || from === to) return columns;
  const next = [...columns];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/**
 * Selects or deselects the named fields, keeping the configured order intact —
 * a re-selected field returns to where the grid already showed it rather than
 * to the back of the list or to its position in the sample.
 */
export function applyVisibleFieldSelection(
  discovered: ProfileColumn[],
  configured: ProfileColumn[],
  visibleNames: Set<string>,
  selected: boolean,
): ProfileColumn[] {
  const selectedNames = new Set(configured.map((field) => field.name));
  for (const name of visibleNames) {
    if (selected) selectedNames.add(name);
    else selectedNames.delete(name);
  }
  return availableProfileFields(discovered, configured).filter((field) =>
    selectedNames.has(field.name),
  );
}

/** The control kinds a column filter can render as, with the server's own
 *  wording. Mirrors query.ColumnFilterKindValues() and the x-enum-labels the
 *  profile schema carries for them. */
export const PROFILE_FILTER_KIND_OPTIONS = [
  { value: "terms", label: "Value list" },
  { value: "match", label: "Pattern list" },
  { value: "exact", label: "Exact match" },
  { value: "text", label: "Text search" },
  { value: "range", label: "Numeric range" },
  { value: "duration", label: "Duration range" },
  { value: "date", label: "Date range" },
  { value: "time", label: "Date & time range" },
  { value: "boolean", label: "Boolean" },
  { value: "none", label: "Not filterable" },
] as const;

/** The server's own default, so an unset limit can be shown for what it does.
 *  Mirrors query.DefaultFilterLookupLimit. */
export const PROFILE_FILTER_DEFAULT_LIMIT = 50;

/** Mirrors query.MaxFilterLookupLimit — the largest head a lookup will serve. */
export const PROFILE_FILTER_MAX_LIMIT = 200;

/**
 * Merges one filter knob into a column's filter block, dropping the block once
 * nothing is left in it.
 *
 * The distinction matters on save: `filter: {}` is a declaration that declares
 * nothing, and the server reads a present-but-empty block differently from an
 * absent one — unchecking the last box has to mean "infer this again", not
 * "override it with silence".
 */
export function patchColumnFilter(
  filter: ProfileColumnFilter | undefined,
  patch: Patch<ProfileColumnFilter>,
): ProfileColumnFilter | undefined {
  const merged = Object.fromEntries(
    Object.entries({ ...filter, ...patch }).filter(
      ([, value]) => value !== undefined,
    ),
  ) as ProfileColumnFilter;
  return Object.keys(merged).length ? merged : undefined;
}

/** What the server picks for a column that declares no filter kind. Mirrors
 *  columnFilterKindFor; text and date are absent there on purpose, so they are
 *  here too. Bytes stays a plain range: a size literal has two bases, so "5MB"
 *  would mean two different numbers. */
export function inferredFilterKind(column: ProfileColumn): string {
  switch (column.type) {
    case "number":
    case "bytes":
      return "range";
    case "duration":
      return "duration";
    case "datetime":
    case "age":
      return "time";
    case "boolean":
      return "boolean";
    case "uuid":
      return "exact";
    case "key_value":
    case "key_values":
    case "json":
      return "none";
    default:
      return "terms";
  }
}

export function patchProfileField(
  field: ProfileColumn,
  patch: Patch<ProfileColumn>,
): ProfileColumn {
  return Object.fromEntries(
    Object.entries({ ...field, ...patch }).filter(
      ([, value]) => value !== undefined,
    ),
  ) as ProfileColumn;
}

export function renameProfileField(
  field: ProfileColumn,
  name: string,
): ProfileColumn {
  const source = field.source ?? (field.cel ? undefined : field.name);
  return patchProfileField(field, {
    name,
    source: source === name ? undefined : source,
  });
}

/**
 * The connection type carried in a lookup option's label.
 *
 * The server renders each option as `"<name> (<type>)"`, so the parenthesised
 * suffix is the **connection** type — not the query provider that reads it. The
 * two coincide often enough (`opensearch`, `loki`, `postgres`) that using one as
 * the other looks correct, and they diverge for exactly the cloud and cluster
 * log backends: an `aws` connection is read by `cloudwatch`, `kubernetes` by
 * `k8s`, `azure` by `azureloganalytics`. Resolving one to the other is
 * providerTypesForConnectionType's job, and it uses the schema rather than a
 * second copy of that mapping.
 */
export function connectionTypeFromLabel(label: string): string | null {
  const match = label.match(/\(([^()]+)\)\s*$/);
  return match?.[1]?.trim() || null;
}

/**
 * The query providers the profile schema says can read this connection type,
 * most specific first, or empty when nothing can read it.
 *
 * The authority is the schema the server already ships: the connection field's
 * lookup scope carries provider → connection types, so inverting it here keeps
 * one mapping rather than a client-side duplicate that can drift.
 */
export function providerTypesForConnectionType(
  connectionType: string,
): string[] {
  const scope = providerConnectionScope();
  const candidates = Object.keys(scope)
    .filter((provider) => scope[provider]?.includes(connectionType))
    .sort();
  if (candidates.length <= 1) return candidates;
  // A provider keyed exactly as the connection type is the one named for it.
  const exact = candidates.find((provider) => provider === connectionType);
  if (exact) return [exact];
  // Otherwise drop the dialect-agnostic umbrella, so `sql_server` resolves to
  // `sqlserver` instead of tying with the generic `sql`. A genuine tie —
  // `google_cloud`, read by both `gcpcloudlogging` and `bigquery` — survives as
  // a list for the caller to disambiguate.
  const specific = candidates.filter((provider) => provider !== "sql");
  return specific.length === 1 ? specific : candidates;
}

function providerConnectionScope(): Record<string, string[]> {
  const provider = profileSchema().properties?.provider as
    | JsonSchemaObject
    | undefined;
  const connection = provider?.properties?.connection as
    | JsonSchemaObject
    | undefined;
  const lookup = connection?.["x-clicky-lookup"] as
    | { scope?: { map?: unknown } }
    | undefined;
  const map = lookup?.scope?.map;
  if (!map || typeof map !== "object") {
    throw new Error(
      "profile schema is missing provider.connection x-clicky-lookup.scope.map — the wizard cannot resolve a provider for a connection without it",
    );
  }
  return map as Record<string, string[]>;
}

export function profileConnectionID(value: string): string | null {
  const prefix = "connection://";
  if (!value.startsWith(prefix)) return null;
  return value.slice(prefix.length).trim() || null;
}

export function profileWizardErrorMessage(
  error: unknown,
  fallback: string,
): string {
  return error instanceof Error && error.message.trim()
    ? error.message.trim()
    : fallback;
}

/**
 * A profile says what to fetch either as a raw query or as a structured search
 * specification — never both, which is why this is an either/or rather than a
 * check on `query` alone.
 */
export function profileWizardHasQuery(draft: ProfileWizardDraft): boolean {
  return Boolean(
    draft.query?.trim() ||
    draft.search !== undefined ||
    draft.provider?.options?.search !== undefined,
  );
}

export function profileWizardStepReady(
  step: (typeof profileWizardSteps)[number]["id"],
  draft: ProfileWizardDraft,
  discovered: ProfileColumn[],
): boolean {
  if (step === "source") {
    return Boolean(draft.provider?.connection && draft.provider.type);
  }
  if (step === "query") {
    return Boolean(profileWizardHasQuery(draft) && discovered.length > 0);
  }
  if (step === "fields") {
    return Boolean(draft.profile?.trim() && draft.columns?.length);
  }
  return (
    Boolean(draft.profile?.trim() && draft.provider?.connection) &&
    discovered.length > 0
  );
}
