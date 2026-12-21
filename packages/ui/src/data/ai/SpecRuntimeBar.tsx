import { RuntimeBar, type RuntimeBarProps } from "../runtime/RuntimeBar";
import type { ChatModel } from "../chat/types";
import type { RuntimeBarAction } from "../runtime/RuntimeBarActions";
import {
  runtimeFieldSupport,
  SUPPORT_ALL_RUNTIME_FIELDS,
} from "../runtime/runtime-field-support";
import {
  familyForModel,
  firstMode,
  runtimeModeError,
  runtimeModeFromModel,
  runtimeModelError,
  SPEC_RUNTIME_FAMILIES,
} from "../runtime/runtime-mode";
import { runtimeSpecFields } from "./runtime-spec-fields";
import type {
  AISpecRuntimeCommit,
  AISpecRuntimeValue,
} from "./SpecRuntimeEditor.model";
import { workspacesFromSandboxCatalog } from "./sandbox-workspaces";
import { withIsolatorAvailability } from "./SpecRuntimeEditor/workspace-availability";
import type {
  SpecRuntimeSandboxCatalog,
  SpecSectionId,
} from "./SpecRuntimeEditor/types";

export type SpecRuntimeBarProps = Pick<
  RuntimeBarProps<AISpecRuntimeValue>,
  | "value"
  | "onChange"
  | "models"
  | "families"
  | "effectiveMode"
  | "effectiveModel"
  | "reasoningEfforts"
  | "ariaLabel"
  | "className"
> & {
  readOnly?: boolean | undefined;
  variant?: "run" | "preset" | undefined;
  sections?: readonly SpecSectionId[] | undefined;
  inheritedCommits?: AISpecRuntimeCommit[] | undefined;
  /** Host settings appended after the spec's own fields, e.g. run presets. */
  fields?: RuntimeBarAction[] | undefined;
  /** Its substrate backends are offered as workspaces in the mode menu. */
  sandboxCatalog?: SpecRuntimeSandboxCatalog | undefined;
  /** Offers only API modes and workspaces. */
  hosted?: boolean | undefined;
};

const EMPTY_FIELDS: RuntimeBarAction[] = [];
const EMPTY_MODELS: ChatModel[] = [];

export function SpecRuntimeBar({
  value,
  onChange,
  models = EMPTY_MODELS,
  families: catalog,
  effectiveMode,
  effectiveModel,
  reasoningEfforts,
  ariaLabel = "Runtime",
  className,
  readOnly = false,
  variant = "run",
  sections,
  inheritedCommits,
  fields: hostFields = EMPTY_FIELDS,
  sandboxCatalog,
  hosted = false,
}: SpecRuntimeBarProps) {
  const families = catalog?.length ? catalog : SPEC_RUNTIME_FAMILIES;
  const family = familyForModel(
    families,
    models,
    value.model || effectiveModel,
  );
  const mode =
    value.mode?.trim() ||
    runtimeModeFromModel(value.model) ||
    effectiveMode ||
    firstMode(families[0] ?? SPEC_RUNTIME_FAMILIES[0]!).id;
  const error =
    runtimeModelError(value.model || effectiveModel) ??
    runtimeModeError(families, mode, family?.id);
  const supports = error
    ? SUPPORT_ALL_RUNTIME_FIELDS
    : runtimeFieldSupport(families, mode, family?.id);
  const change = (next: AISpecRuntimeValue) => {
    if (!readOnly) onChange(next);
  };
  const visibleSections = sections && new Set(sections);
  const fields = runtimeSpecFields({
    value,
    onChange: change,
    models,
    families,
    effectiveMode,
    effectiveModel,
    variant,
    inheritedCommits,
  }).filter(
    (field) =>
      !visibleSections ||
      visibleSections.has(
        field.id === "permissions.mode"
          ? "permissions"
          : field.id === "workflow.commits"
            ? "commit"
            : "workspace",
      ),
  );
  return (
    <fieldset
      disabled={readOnly}
      className="m-0 min-w-0 border-0 p-0 disabled:opacity-50"
    >
      <RuntimeBar
        value={value}
        onChange={change}
        models={models}
        families={families}
        workspaces={withIsolatorAvailability(workspacesFromSandboxCatalog(sandboxCatalog), value)}
        hosted={hosted}
        effectiveMode={effectiveMode}
        effectiveModel={effectiveModel}
        reasoningEfforts={reasoningEfforts}
        showModel={supports("model")}
        showEffort={supports("effort")}
        showCost={supports("budget.cost")}
        showTimeout={supports("budget.timeout")}
        actions={{ fields: [...fields, ...hostFields] }}
        ariaLabel={ariaLabel}
        className={className}
      />
    </fieldset>
  );
}
