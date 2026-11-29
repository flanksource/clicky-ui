import type {
  JsonSchemaObject,
  JsonSchemaProperty,
} from "../../components/json-schema-form-types";

export type ProcessorSpec = {
  use?: string;
  type?: string;
  config?: Record<string, unknown>;
};

export type ProcessorPreset = {
  type: string;
  title?: string;
  description?: string;
  config?: Record<string, unknown>;
};

/**
 * What the profile schema says about processors: the library presets, and the
 * config schema each registered processor type declares for itself. Both come
 * from the generated `processors` property, so a type the server does not
 * register cannot be offered and a setting it does not decode cannot be edited.
 */
export type ProcessorCatalog = {
  presets: Record<string, ProcessorPreset>;
  configSchemas: Record<string, JsonSchemaObject>;
};

/**
 * processorCatalog reads the catalog off the profile schema's `processors`
 * property: `x-clicky-presets`, and one `items.allOf` branch per type of the form
 * `{if: {properties: {type: {const}}}, then: {properties: {config}}}`.
 */
export function processorCatalog(
  processors: JsonSchemaProperty | undefined,
): ProcessorCatalog {
  if (!processors) {
    throw new Error("profile schema does not define processors");
  }
  const branches = processors.items?.allOf;
  if (!Array.isArray(branches)) {
    throw new Error(
      "profile schema processors.items has no allOf of per-type config schemas",
    );
  }
  const configSchemas: Record<string, JsonSchemaObject> = {};
  for (const branch of branches) {
    const type = branch.if?.properties?.type?.const;
    const config = branch.then?.properties?.config;
    if (typeof type !== "string" || !config) {
      throw new Error(
        `processors.items.allOf branch is not a type-keyed config schema: ${JSON.stringify(branch)}`,
      );
    }
    configSchemas[type] = config as JsonSchemaObject;
  }
  return {
    presets:
      (processors["x-clicky-presets"] as
        | Record<string, ProcessorPreset>
        | undefined) ?? {},
    configSchemas,
  };
}

/**
 * configOverrides is what a step has to carry so that, merged over its preset,
 * it yields `next`: only the keys whose value differs from the preset's. Blank
 * keys the preset does not set are dropped — the schema documents blank as
 * "unset", and writing `column: ""` into the profile would say otherwise.
 */
export function configOverrides(
  next: Record<string, unknown>,
  preset: ProcessorPreset | undefined,
): Record<string, unknown> {
  const inherited = preset?.config ?? {};
  return Object.fromEntries(
    Object.entries(next).filter(([key, value]) => {
      if (key in inherited) {
        return JSON.stringify(value) !== JSON.stringify(inherited[key]);
      }
      return value !== undefined && value !== "";
    }),
  );
}

export type ProcessorConfigIssue = {
  key: string;
  severity: "error" | "warning";
  message: string;
};

export type ResolvedProcessorKey = {
  key: string;
  value: unknown;
  origin: "preset" | "override";
  presetValue?: unknown;
};

export function effectiveType(
  spec: ProcessorSpec,
  preset: ProcessorPreset | undefined,
): string {
  return spec.type?.trim() || preset?.type || "";
}

export function resolveConfig(
  spec: ProcessorSpec,
  preset: ProcessorPreset | undefined,
): ResolvedProcessorKey[] {
  const presetConfig = preset?.config ?? {};
  const override = spec.config ?? {};
  const keys = [
    ...new Set([...Object.keys(presetConfig), ...Object.keys(override)]),
  ].sort();

  return keys.map((key) => {
    if (!(key in override)) {
      return { key, value: presetConfig[key], origin: "preset" as const };
    }
    return {
      key,
      value: override[key],
      origin: "override" as const,
      ...(key in presetConfig ? { presetValue: presetConfig[key] } : {}),
    };
  });
}

export function effectiveConfig(
  spec: ProcessorSpec,
  preset: ProcessorPreset | undefined,
): Record<string, unknown> {
  return { ...preset?.config, ...spec.config };
}

/**
 * validateProcessor reports what the server would reject or silently ignore.
 * Keys, enums, minimums and required keys come from the type's own config
 * schema; the cross-field rules below are the ones a schema cannot state.
 */
export function validateProcessor(
  spec: ProcessorSpec,
  catalog: ProcessorCatalog,
): ProcessorConfigIssue[] {
  const preset = spec.use ? catalog.presets[spec.use] : undefined;
  const issues: ProcessorConfigIssue[] = [];
  const type = effectiveType(spec, preset);

  if (!type) {
    return [
      {
        key: "type",
        severity: "error",
        message: "Pick a library processor or a type.",
      },
    ];
  }
  if (spec.use && spec.type && preset && spec.type !== preset.type) {
    issues.push({
      key: "type",
      severity: "error",
      message: `${spec.use} is a ${preset.type}; setting type to ${spec.type} is rejected rather than merged.`,
    });
  }

  const schema = catalog.configSchemas[type];
  if (!schema) {
    return [
      ...issues,
      {
        key: "type",
        severity: "error",
        message: `No processor is registered for type ${type}.`,
      },
    ];
  }

  const declared = schema.properties ?? {};
  for (const key of Object.keys(spec.config ?? {})) {
    if (key in declared) continue;
    issues.push({
      key,
      severity: "warning",
      message: `Not a key ${type} declares. Unknown keys are dropped without an error, so this line does nothing.`,
    });
  }

  const config = effectiveConfig(spec, preset);
  issues.push(...schemaIssues(type, schema, config));
  issues.push(...crossFieldIssues(type, config));
  return issues;
}

function schemaIssues(
  type: string,
  schema: JsonSchemaObject,
  config: Record<string, unknown>,
): ProcessorConfigIssue[] {
  const issues: ProcessorConfigIssue[] = [];
  for (const key of schema.required ?? []) {
    if (isBlank(config[key])) {
      issues.push({ key, severity: "error", message: `${type} requires ${key}.` });
    }
  }
  for (const [key, field] of Object.entries(schema.properties ?? {})) {
    const value = config[key];
    if (isBlank(value)) continue;
    if (field.enum && !field.enum.includes(value)) {
      issues.push({
        key,
        severity: "error",
        message: `${key} ${JSON.stringify(value)} is not one of ${field.enum.join(", ")}.`,
      });
    }
    if (field.minimum !== undefined && typeof value === "number" && value < field.minimum) {
      issues.push({
        key,
        severity: "error",
        message: `${key} cannot be below ${field.minimum}.`,
      });
    }
  }
  return issues;
}

function crossFieldIssues(
  type: string,
  config: Record<string, unknown>,
): ProcessorConfigIssue[] {
  const issues: ProcessorConfigIssue[] = [];
  const hasSet = isRecord(config.set) && Object.keys(config.set).length > 0;
  const hasEmit = typeof config.emit === "string" && config.emit.trim() !== "";

  if (hasSet && hasEmit) {
    issues.push({
      key: "emit",
      severity: "error",
      message: "Sets both set and emit; pick one.",
    });
  }
  if (type === "cel.batch") {
    if (!hasSet && !hasEmit) {
      issues.push({
        key: "set",
        severity: "error",
        message: "Batch requires either set or emit.",
      });
    }
    if (config.boundary && config.continuation) {
      issues.push({
        key: "boundary",
        severity: "error",
        message:
          "Boundary already replaces the timestamp rule; setting continuation as well is ambiguous.",
      });
    }
  }
  return issues;
}

function isBlank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

export function pagingBlock(
  type: string,
): { kind: "inherent" | "gap"; reason: string } | undefined {
  if (type === "sqlite.merge" || type === "sqlite.recon") {
    return {
      kind: "inherent",
      reason: "Loads the whole result set before any row is correct.",
    };
  }
  return undefined;
}

export function reorder<T>(items: T[], from: number, to: number): T[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved as T);
  return next;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
