import {
  sandboxOf,
  withoutWorkspaceSandbox,
  workspaceForSandbox,
  type RuntimeBarWorkspace,
} from "../../runtime/RuntimeBar.workspace";
import type { AISpecRuntimeValue } from "../SpecRuntimeEditor.model";
import { workspaceIsolates } from "../SpecRuntimeEditor/update";

export type AIPromptRunSpec = AISpecRuntimeValue & {
  messages?: unknown[];
  toolPreferences?: unknown;
  toolApproval?: unknown;
};

export type AISpecRuntimeModel = Pick<
  AISpecRuntimeValue,
  "model" | "id" | "mode" | "temperature" | "effort" | "noCache" | "fallbacks"
>;

export type AIPromptRunValue = {
  variables?: Record<string, unknown>;
  spec?: AIPromptRunSpec;
  runtimes?: AISpecRuntimeModel[];
  chat?: boolean;
  /** Ordered runtime presets layered under spec. */
  presets?: string[];
  /** @deprecated Ignored by current hosts; use presets. */
  runtimeProfile?: string;
};

const MODEL_KEYS = [
  "model",
  "id",
  "mode",
  "temperature",
  "effort",
  "noCache",
  "fallbacks",
] as const satisfies readonly (keyof AISpecRuntimeModel)[];

export function runtimeModelFromSpec(
  spec: AIPromptRunSpec | undefined,
): AISpecRuntimeModel {
  if (!spec) return {};
  const model: AISpecRuntimeModel = {};
  for (const key of MODEL_KEYS) {
    const value = spec[key];
    if (value !== undefined) {
      Object.assign(model, { [key]: value });
    }
  }
  return model;
}

export function runtimeRows(value: AIPromptRunValue): AISpecRuntimeModel[] {
  return value.runtimes?.length
    ? value.runtimes
    : [runtimeModelFromSpec(value.spec)];
}

export function withRuntimeRows(
  value: AIPromptRunValue,
  rows: AISpecRuntimeModel[],
): AIPromptRunValue {
  const first = rows[0] ?? {};
  const spec = withRuntimeModel(value.spec ?? {}, first);
  if (rows.length <= 1) {
    const next = { ...value, spec };
    delete next.runtimes;
    return next;
  }
  return { ...value, spec, runtimes: rows };
}

export type PromptRunModelMode = "single" | "multi";

export function modelModeOf(value: AIPromptRunValue): PromptRunModelMode {
  return runtimeRows(value).length > 1 ? "multi" : "single";
}

// Multi-model means at least two comparison rows, so switching seeds a second
// row on the first row's mode and switching back keeps only the first row.
export function withModelMode(
  value: AIPromptRunValue,
  mode: PromptRunModelMode,
): AIPromptRunValue {
  const rows = runtimeRows(value);
  if (mode === "single") return withRuntimeRows(value, rows.slice(0, 1));
  if (rows.length > 1) return value;
  const first = rows[0] ?? {};
  return withRuntimeRows(value, [
    first,
    first.mode ? { mode: first.mode } : {},
  ]);
}

export type AISingleRuntime = AISpecRuntimeModel &
  Pick<AISpecRuntimeValue, "budget" | "sandbox">;

// The single bar also owns the spec's limits and the substrate workspace it
// picks, so both travel with its runtime and land back on the spec.
export function singleRuntimeOf(value: AIPromptRunValue): AISingleRuntime {
  const runtime: AISingleRuntime = { ...runtimeRows(value)[0] };
  if (value.spec?.budget) runtime.budget = value.spec.budget;
  if (value.spec?.sandbox) runtime.sandbox = value.spec.sandbox;
  return runtime;
}

export function withSingleRuntime(
  value: AIPromptRunValue,
  { budget, sandbox, ...runtime }: AISingleRuntime,
): AIPromptRunValue {
  const spec = { ...value.spec };
  if (budget) spec.budget = budget;
  else delete spec.budget;
  if (sandbox) spec.sandbox = sandbox;
  else delete spec.sandbox;
  return withRuntimeRows({ ...value, spec }, [runtime]);
}

// A recent runtime replaces the single run's model identity (limits stay on the
// spec) or joins a multi-model run as another comparison row.
export function withRecentRuntime(
  value: AIPromptRunValue,
  runtime: AISpecRuntimeModel,
  workspaces: RuntimeBarWorkspace[] = [],
): AIPromptRunValue {
  const single = modelModeOf(value) === "single";
  const next = withRuntimeRows(
    value,
    single ? [runtime] : [...runtimeRows(value), runtime],
  );
  // The spec-wide workspace must still serve the mode the single run now uses;
  // otherwise the pair is invalid, so the workspace is dropped with the old mode.
  const workspace = workspaceForSandbox(workspaces, sandboxOf(next.spec ?? {}));
  const mode = next.spec?.mode;
  if (
    single &&
    workspace?.modes?.length &&
    mode &&
    !workspace.modes.includes(mode) &&
    next.spec
  ) {
    return { ...next, spec: withoutWorkspaceSandbox(next.spec) };
  }
  return next;
}

/** Workspaces the spec's checkout or worktree already isolates are listed but disabled. */
export function withIsolatorAvailability(
  workspaces: RuntimeBarWorkspace[],
  spec: AIPromptRunSpec | undefined,
): RuntimeBarWorkspace[] {
  if (!spec || !workspaceIsolates(spec)) return workspaces;
  return workspaces.map((workspace) => ({
    ...workspace,
    unavailableReason:
      workspace.unavailableReason ??
      `${workspace.label ?? workspace.name} materializes its own working tree, so it cannot be combined with the checkout or worktree set in Workspace. Register exactly one isolator.`,
  }));
}

export const RECENT_RUNTIME_LIMIT = 5;

// Newest first. A row that inherits both model and mode says nothing about
// which runtime was used, so it is not worth offering again.
export function recordRecentRuntimes(
  recent: readonly AISpecRuntimeModel[],
  used: readonly AISpecRuntimeModel[],
): AISpecRuntimeModel[] {
  const next = [
    ...used.filter((runtime) => runtime.model || runtime.mode),
    ...recent,
  ];
  const seen = new Set<string>();
  return next
    .filter((runtime) => {
      const key = recentRuntimeKey(runtime);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, RECENT_RUNTIME_LIMIT);
}

export function recentRuntimeKey(runtime: AISpecRuntimeModel): string {
  return JSON.stringify(MODEL_KEYS.map((key) => runtime[key] ?? null));
}

function withRuntimeModel(
  spec: AIPromptRunSpec,
  model: AISpecRuntimeModel,
): AIPromptRunSpec {
  const next = { ...spec };
  for (const key of MODEL_KEYS) {
    delete next[key];
  }
  return { ...next, ...model };
}
