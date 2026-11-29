import type {
  JsonSchemaObject,
  JsonSchemaProperty,
} from "../../components/json-schema-form-types";
import { stripSurroundingChars } from "../../lib/string";
import { profileSchema } from "../profileApi";
import { validateProfileParams } from "../fields/profileParamModel";
import type {
  ProfileColumn,
  ProfileWizardDraft,
} from "../wizard/profileWizardModel";

/**
 * The schema the raw-YAML editor validates against. It is read through the
 * configured accessor rather than bundled: the document is generated from
 * commons-db's Go types and served by the host, so a copy here would drift.
 */
export function profileEditorSchema(): JsonSchemaObject {
  return profileSchema();
}

export const profileEditorSections = [
  { id: "spans", label: "Spans", hint: "Canonical fields and attributes" },
  { id: "general", label: "General", hint: "Name, source, options" },
  {
    id: "source",
    label: "Query",
    hint: "Query, conditions, sample",
  },
  { id: "columns", label: "Columns", hint: "Fields, labels, expressions" },
  { id: "parameters", label: "Parameters", hint: "Named query inputs" },
  {
    id: "processors",
    label: "Processors",
    hint: "Ordered post-query transformations",
  },
  { id: "raw", label: "Raw YAML", hint: "Edit the document directly" },
] as const;

export type ProfileEditorSection = (typeof profileEditorSections)[number]["id"];

export const profileGeneralOptionKeys = [
  "imports",
  "aliases",
  "output",
  "ignore",
];
export const profileProcessorKeys = ["processors"];

export type ProfileSectionStatus = {
  badge?: string | undefined;
  attention?: boolean | undefined;
};

/**
 * Rail annotations per section. The route replaced tabs with a vertical rail,
 * which has room to say how much each section holds — so a stale sample or an
 * empty column set is visible without opening the section.
 */
export function profileEditorSectionStatus({
  draft,
  availableColumns,
  sampleStale,
}: {
  draft: ProfileWizardDraft;
  availableColumns: number;
  sampleStale: boolean;
}): Record<ProfileEditorSection, ProfileSectionStatus> {
  const configured = draft.columns?.length ?? 0;
  const params = Array.isArray(draft.params) ? draft.params.length : 0;
  const processors = Array.isArray(draft.processors)
    ? draft.processors.length
    : 0;
  return {
    spans: {},
    // The source lives in General, so it carries the provider and its absence.
    general: {
      badge: draft.provider?.type || undefined,
      attention: !draft.profile?.trim() || !draft.provider?.type?.trim(),
    },
    source: { attention: sampleStale },
    columns: {
      badge: `${configured}/${Math.max(availableColumns, configured)}`,
      attention: configured === 0,
    },
    parameters: { badge: params ? String(params) : undefined },
    processors: { badge: processors ? String(processors) : undefined },
    raw: {},
  };
}

export function cloneProfileDraft(
  value: Record<string, unknown>,
): ProfileWizardDraft {
  return structuredClone(value) as ProfileWizardDraft;
}

export function profileSchemaProjection(keys: string[]): JsonSchemaObject {
  const properties = Object.fromEntries(
    keys.flatMap((key) => {
      const property = profileSchema().properties?.[key];
      return property ? [[key, property]] : [];
    }),
  );
  return {
    type: "object",
    properties,
    required: (profileSchema().required ?? []).filter((key) =>
      keys.includes(key),
    ),
  };
}

// An option rendered with the workload-URL selector is an inline address used
// instead of a saved connection, so it belongs beside the connection picker.
const INLINE_CONNECTION_COMPONENT = "k8s-url-selector";

// An option the schema places in the Source panel: it describes the documents
// the provider reads (their format, which fields hold a span's identity), not
// the query it runs.
const SOURCE_SECTION = "source";

function belongsToSource(field: JsonSchemaProperty): boolean {
  return (
    field["x-clicky-component"] === INLINE_CONNECTION_COMPONENT ||
    field["x-clicky-section"] === SOURCE_SECTION
  );
}

/**
 * A provider's options schema. `part` splits it: "connection" keeps the options
 * the Source panel shows — inline addresses that stand in for a saved
 * connection, and options marked `x-clicky-section: source` — and "query"
 * keeps everything else.
 */
export function providerOptionsSchema(
  providerType: string,
  part: "connection" | "query",
): JsonSchemaObject {
  const definition = profileSchema().$defs?.[providerType];
  const options = definition?.properties?.options;
  if (!options || options.type !== "object") {
    return part === "connection"
      ? { type: "object", properties: {} }
      : { type: "object", properties: {}, additionalProperties: true };
  }
  const schema = structuredClone(options) as JsonSchemaObject;
  schema.properties = Object.fromEntries(
    Object.entries(schema.properties ?? {}).filter(
      ([, field]) => belongsToSource(field) === (part === "connection"),
    ),
  );
  if (schema.required)
    schema.required = schema.required.filter((key) => key in schema.properties!);
  return schema;
}

/**
 * The Source section's one flat form: the provider type, the saved connection
 * and the provider's inline connection options (address and friends). They are
 * one schema so they share a single label/value grid, which is what makes the
 * section a single inline column rather than two forms with misaligned labels.
 */
export function providerSourceSchema(
  inlineConnection: JsonSchemaObject,
): JsonSchemaObject {
  const provider = profileSchema().properties?.provider?.properties;
  if (!provider?.type) {
    throw new Error("profile schema is missing provider.type");
  }
  if (!provider.connection) {
    throw new Error("profile schema is missing provider.connection");
  }
  const inline = inlineConnection.properties ?? {};
  const clash = Object.keys(inline).filter(
    (key) => key === "type" || key === "connection",
  );
  if (clash.length > 0) {
    throw new Error(
      `inline connection options collide with the provider source fields: ${clash.join(", ")}`,
    );
  }
  return {
    type: "object",
    required: ["type", ...(inlineConnection.required ?? [])],
    // The provider and its connection lead, ahead of any option that carries
    // its own order (the OpenTelemetry document fields do).
    properties: {
      type: { ...provider.type, title: "Provider type", "x-clicky-order": 0 },
      connection: { ...provider.connection, "x-clicky-order": 1 },
      ...inline,
    },
  };
}

/**
 * Folds an edit of the Source form back into the draft's provider. Only what
 * actually changed is written, so editing one field never rewrites another and
 * the provider keeps every key the form does not render.
 */
export function applyProviderSourceEdit({
  draft,
  next,
  inlineKeys,
}: {
  draft: ProfileWizardDraft;
  next: Record<string, unknown>;
  inlineKeys: string[];
}): ProfileWizardDraft {
  if (typeof next.type !== "string") {
    throw new Error("provider.type must be a string");
  }
  if (typeof next.connection !== "string") {
    throw new Error("provider.connection must be a string");
  }
  const current = draft.provider?.options ?? {};
  const edited = inlineKeys.filter(
    (key) =>
      key in next && JSON.stringify(next[key]) !== JSON.stringify(current[key]),
  );
  return {
    ...draft,
    provider: {
      ...draft.provider,
      ...(next.type !== (draft.provider?.type ?? "") ? { type: next.type } : {}),
      ...(next.connection !== (draft.provider?.connection ?? "")
        ? { connection: next.connection }
        : {}),
      ...(edited.length > 0
        ? {
            options: {
              ...current,
              ...Object.fromEntries(edited.map((key) => [key, next[key]])),
            },
          }
        : {}),
    },
  };
}

export function mergeProfileProjection(
  draft: ProfileWizardDraft,
  keys: string[],
  next: Record<string, unknown>,
): ProfileWizardDraft {
  const merged = { ...draft };
  for (const key of keys) delete merged[key];
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(next, key))
      merged[key] = next[key];
  }
  return merged;
}

export function mergeSampledProfileColumns(
  configured: ProfileColumn[],
  sampled: ProfileColumn[],
): ProfileColumn[] {
  const configuredNames = new Set(configured.map((column) => column.name));
  return [
    ...configured.map((column) => ({ ...column })),
    ...sampled
      .filter((column) => !configuredNames.has(column.name))
      .map((column) => ({ ...column })),
  ];
}

export function resetProfileColumns(
  draft: ProfileWizardDraft,
  sampled: ProfileColumn[],
): ProfileWizardDraft {
  if (sampled.length === 0) {
    throw new Error("Cannot reset profile columns without sampled columns");
  }
  return { ...draft, columns: structuredClone(sampled) };
}

export function profileColumnResetState({
  providerType,
  sampledColumnCount,
  sampleStale,
}: {
  providerType: string;
  sampledColumnCount: number;
  sampleStale: boolean;
}) {
  if (providerType !== "opensearch") {
    return { visible: false, disabled: true, title: "" };
  }
  if (sampledColumnCount === 0) {
    return {
      visible: true,
      disabled: true,
      title: "Run a sample before resetting columns",
    };
  }
  if (sampleStale) {
    return {
      visible: true,
      disabled: true,
      title: "Run another sample for the current source and query",
    };
  }
  return {
    visible: true,
    disabled: false,
    title: "Replace configured columns with the latest sample",
  };
}

export function profileSampleSignature(draft: ProfileWizardDraft): string {
  return JSON.stringify({
    provider: draft.provider ?? {},
    query: draft.query ?? "",
    search:draft.search,
    namespace: draft.namespace,
    imports: draft.imports,
    params: draft.params,
    processors: draft.processors,
  });
}

export function validateProfileEditorDraft(
  draft: ProfileWizardDraft,
): string | null {
  if (!draft.profile?.trim()) return "Profile name is required";
  if (!draft.provider?.type?.trim()) return "Provider type is required";
  const names = new Set<string>();
  for (const column of draft.columns ?? []) {
    const name = column.name.trim();
    if (!name) return "Every column needs a name";
    if (names.has(name)) return `Column name "${name}" is duplicated`;
    names.add(name);
  }
  return validateProfileParams(draft.params, draft.provider?.type);
}

export function profileUpdateConflictTarget(error: string): string | null {
  if (!error.includes("PROFILE_NAME_CONFLICT")) return null;
  return error.match(/existing profile "([^"]+)"/)?.[1] ?? null;
}

export function profileRoute(name: string): string {
  const slug = stripSurroundingChars(
    Array.from(name.trim().toLowerCase())
      .map((character) =>
        /[a-z0-9]/.test(character)
          ? character
          : /[ ._/-]/.test(character)
            ? "-"
            : "",
      )
      .join(""),
    "-",
  );
  return `/profile-${slug}`;
}

/** Deep-linkable editor route for a profile surface (`profile-os2`). */
export function profileEditRoute(surfaceKey: string): string {
  return `/${surfaceKey}/edit`;
}

/** Surface key an edit route addresses, or null when the path is not one. */
export function profileEditSurfaceKey(pathname: string): string | null {
  return pathname.match(/^\/(profile-[^/]+)\/edit\/?$/)?.[1] ?? null;
}
