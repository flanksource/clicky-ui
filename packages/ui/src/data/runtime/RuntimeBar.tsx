import { useState } from "react";
import { DEFAULT_REASONING_EFFORTS } from "../chat/effort-icons";
import type { ChatModel, ChatModelRuntime } from "../chat/types";
import { withBudgetLimit, type RuntimeBarBudget } from "./RuntimeBar.limits";
import { runtimeModelForValue } from "./RuntimeBar.model";
import { RuntimeBarLayout } from "./RuntimeBarLayout";
import type { RuntimeBarActionsProps } from "./RuntimeBarActions";
import { timeoutField, budgetField, effortField } from "./RuntimeBar.fields";
import {
  modelGroupsForMode,
  runtimeModes,
  withRuntimeMode,
} from "./RuntimeBar.selection";
import {
  HOSTED_RUNTIME_MODES,
  sandboxOf,
  withoutWorkspaceSandbox,
  withCatalogAvailability,
  withWorkspaceSandbox,
  workspaceForSandbox,
  workspaceModeOption,
  workspaceNameForModeId,
  workspaceRuntimeMode,
  type RuntimeBarSandbox,
  type RuntimeBarWorkspace,
} from "./RuntimeBar.workspace";
import { isSelectableModel } from "./availability";
import {
  effortOptionsForModel,
  reconcileModelCapabilities,
} from "./model-capabilities";
import {
  SPEC_RUNTIME_FAMILIES,
  familyById,
  selectionForRuntime,
  runtimeModeFromModel,
  type SpecRuntimeFamily,
} from "./runtime-mode";

export type RuntimeBarValue = ChatModelRuntime & {
  cliArgs?: Record<string, unknown>;
  /** Run limits edited by the opt-in timeout and max cost controls. */
  budget?: RuntimeBarBudget;
};

export type RuntimeBarProps<T extends RuntimeBarValue = RuntimeBarValue> = {
  value: T;
  onChange: (value: T) => void;
  /** Model catalog grouped by family and filtered by the selected mode. */
  models?: ChatModel[] | undefined;
  families?: SpecRuntimeFamily[] | undefined;
  /** Substrate backends offered after the catalog modes. */
  workspaces?: RuntimeBarWorkspace[] | undefined;
  /** Resolved sandbox displayed when the editable value inherits it. */
  effectiveSandbox?: RuntimeBarSandbox | undefined;
  /** Offers only API modes and workspaces, as a hosted server runs nothing locally. */
  hosted?: boolean | undefined;
  /** Resolved mode shown when the editable value inherits it from another layer. */
  effectiveMode?: string | undefined;
  /** Resolved model used to identify the inherited provider family without persisting it. */
  effectiveModel?: string | undefined;
  /** Effort tiers offered when the catalog does not describe the model. */
  reasoningEfforts?: string[] | undefined;
  /** Locks model identity (family, mode, and model) while leaving effort editable. */
  locked?: boolean | undefined;
  /** Whether the selected runtime exposes a model argument. */
  showModel?: boolean | undefined;
  /** Whether the selected runtime exposes reasoning effort. */
  showEffort?: boolean | undefined;
  /** Opt-in control for `budget.timeout`. */
  showTimeout?: boolean | undefined;
  /** Opt-in control for `budget.cost`. */
  showCost?: boolean | undefined;
  /** Host-level settings belonging to the surrounding spec rather than this runtime row. */
  actions?:
    | Pick<RuntimeBarActionsProps, "fields" | "menu" | "menuLabel">
    | undefined;
  ariaLabel?: string | undefined;
  className?: string | undefined;
};

const EMPTY_WORKSPACES: RuntimeBarWorkspace[] = [];
const EMPTY_MODELS: ChatModel[] = [];

/** Mode-first runtime controls with settings that adapt to the container width. */
export function RuntimeBar<T extends RuntimeBarValue>({
  value,
  onChange,
  models = EMPTY_MODELS,
  families = SPEC_RUNTIME_FAMILIES,
  workspaces = EMPTY_WORKSPACES,
  effectiveSandbox,
  hosted = false,
  effectiveMode,
  effectiveModel,
  reasoningEfforts = DEFAULT_REASONING_EFFORTS,
  locked = false,
  showModel = true,
  showEffort = true,
  showTimeout = false,
  showCost = false,
  actions,
  ariaLabel = "Runtime",
  className,
}: RuntimeBarProps<T>) {
  const [preference, setPreference] = useState<{
    model: string | undefined;
    family: string | undefined;
  }>({ model: effectiveModel, family: undefined });
  if (preference.model !== effectiveModel) {
    setPreference({ model: effectiveModel, family: undefined });
  }
  const preferredFamily =
    preference.model === effectiveModel ? preference.family : undefined;
  const { specMode, family, modes, mode, groups, resolvedModel, selectedModelUnavailable, inheritedModelLabel } =
    resolveRuntimeIdentity({ value, models, families, effectiveMode, effectiveModel, preferredFamily });
  const supportedEfforts = effortOptionsForModel(
    resolvedModel,
    reasoningEfforts,
  );
  const sandbox = sandboxOf(value);
  const authoredWorkspace = workspaceForSandbox(workspaces, sandbox);
  const workspace = sandbox === undefined
    ? workspaceForSandbox(workspaces, effectiveSandbox)
    : authoredWorkspace;
  const availableWorkspaces = workspaces.map((entry) => withCatalogAvailability(entry, modes));
  const menuModes = [
    ...(hosted
      ? modes.filter((entry) => HOSTED_RUNTIME_MODES.includes(entry.id))
      : modes),
    ...availableWorkspaces.map(workspaceModeOption),
  ];

  const applyMode = (familyId: string, modeId: string) => {
    setPreference({ model: effectiveModel, family: familyId });
    const next = applyRuntimeMode({
      value, models, families, reasoningEfforts, modeId, specMode,
      currentMode: mode.id, modes, availableWorkspaces, authoredWorkspace,
    });
    if (next !== value) onChange(next);
  };

  const applyCustomModel = (model: string) => {
    onChange(
      withOptionalRuntimeValue(withoutCatalogModel(value), "model", model),
    );
  };
  // A family's model catalog can serve several modes. Selecting a row must not
  // silently move the user away from the mode they chose.
  const applyModel = (model: ChatModel) => {
    const next = reconcileModelCapabilities(
      withoutCatalogModel(value),
      model,
      reasoningEfforts,
      { mode: mode.id },
    );
    onChange(next);
  };
  const clearModel = () => {
    onChange(withoutCatalogModel(value));
  };
  const applyEffort = (effort: string) =>
    onChange(withOptionalRuntimeValue(value, "effort", effort));

  const fields = [
    ...(showEffort && supportedEfforts.length > 0
      ? [
          effortField({
            value: value.effort,
            offered: reasoningEfforts,
            supported: supportedEfforts,
            onChange: applyEffort,
          }),
        ]
      : []),
    ...(actions?.fields ?? []),
    ...(showCost
      ? [
          budgetField({
            value: value.budget?.cost,
            onChange: (cost) => onChange(withBudgetLimit(value, "cost", cost)),
          }),
        ]
      : []),
    ...(showTimeout
      ? [
          timeoutField({
            value: value.budget?.timeout,
            onChange: (timeout) =>
              onChange(withBudgetLimit(value, "timeout", timeout)),
          }),
        ]
      : []),
  ];
  return (
    <RuntimeBarLayout
      ariaLabel={ariaLabel}
      className={className}
      actions={{ ...actions, fields }}
      identity={{
        family,
        mode: workspace ? workspaceModeOption(workspace) : mode,
        modes: menuModes,
        groups,
        selectedModel: resolvedModel,
        model: value.model,
        unavailable: selectedModelUnavailable,
        inheritedModelLabel,
        locked,
        showModel,
        onModeChange: (modeId) => applyMode(family.id, modeId),
        onCustomModel: applyCustomModel,
        onModelSelect: applyModel,
        onModelClear: clearModel,
        onFamilySelect: (familyId) => {
          setPreference({ model: effectiveModel, family: familyId });
          onChange(withoutCatalogModel(value));
        },
      }}
    />
  );
}

function resolveRuntimeIdentity({
  value, models, families, effectiveMode, effectiveModel, preferredFamily,
}: {
  value: RuntimeBarValue;
  models: ChatModel[];
  families: SpecRuntimeFamily[];
  effectiveMode: string | undefined;
  effectiveModel: string | undefined;
  preferredFamily: string | undefined;
}) {
  const specMode = value.mode?.trim() || runtimeModeFromModel(value.model) || effectiveMode?.trim();
  const selection = selectionForRuntime(
    families,
    specMode,
    value.id || value.model || (preferredFamily ? undefined : effectiveModel),
    models,
    preferredFamily,
  );
  const family = familyById(families, selection.family);
  const modes = runtimeModes(families);
  const mode = modes.find((entry) => entry.id === selection.mode);
  if (!mode) throw new Error(`No available runtime mode for ${JSON.stringify(selection.mode)}`);
  const groups = modelGroupsForMode({ models, families, mode: mode.id });
  const resolvedModel = runtimeModelForValue(groups.flatMap((group) => group.models), value);
  const selectedModelUnavailable = Boolean(
    !resolvedModel && (value.id || value.model) &&
    runtimeModelForValue(models, value, (entry) => !isSelectableModel(entry)),
  );
  const inheritedModelLabel = !value.model && !value.id && effectiveModel !== undefined
    ? runtimeModelForValue(models, { model: effectiveModel }, isSelectableModel)?.label ?? effectiveModel
    : undefined;
  return { specMode, family, modes, mode, groups, resolvedModel, selectedModelUnavailable, inheritedModelLabel };
}

function applyRuntimeMode<T extends RuntimeBarValue>({
  value, models, families, reasoningEfforts, modeId, specMode,
  currentMode, modes, availableWorkspaces, authoredWorkspace,
}: {
  value: T;
  models: ChatModel[];
  families: SpecRuntimeFamily[];
  reasoningEfforts: string[];
  modeId: string;
  specMode: string | undefined;
  currentMode: string;
  modes: ReturnType<typeof runtimeModes>;
  availableWorkspaces: RuntimeBarWorkspace[];
  authoredWorkspace: RuntimeBarWorkspace | undefined;
}): T {
  const backend = workspaceNameForModeId(modeId);
  if (backend === undefined) {
    const leavesWorkspace = availableWorkspaces.some((entry) => entry.name === authoredWorkspace?.name);
    return withRuntimeMode({
      value: leavesWorkspace ? withoutWorkspaceSandbox(value) : value,
      models, families, mode: modeId, reasoningEfforts,
    });
  }
  const target = availableWorkspaces.find((entry) => entry.name === backend);
  if (!target) throw new Error(`Unknown substrate workspace ${JSON.stringify(backend)}`);
  if (target.unavailableReason) throw new Error(target.unavailableReason);
  const base = withWorkspaceSandbox(value, target.name);
  const mode = workspaceRuntimeMode(target, currentMode, modes);
  if (mode === currentMode && (specMode === undefined || specMode === currentMode)) return base;
  return withRuntimeMode({ value: base, models, families, mode, reasoningEfforts });
}

function withoutCatalogModel<T extends RuntimeBarValue>(value: T): T {
  return withOptionalRuntimeValue(
    withOptionalRuntimeValue(value, "model", undefined),
    "id",
    undefined,
  );
}

function withOptionalRuntimeValue<T extends RuntimeBarValue>(
  value: T,
  key: keyof RuntimeBarValue,
  next: unknown,
): T {
  const updated = { ...value } as Record<string, unknown>;
  if (next === undefined || next === "") {
    delete updated[key];
  } else {
    updated[key] = next;
  }
  return updated as T;
}
