import type { ReactNode } from "react";
import { UiGearSix } from "../../../icons";
import type { ChatModel } from "../../chat/types";
import type { RuntimeBarActionsProps } from "../../runtime/RuntimeBarActions";
import type { SpecRuntimeFamily } from "../../runtime/runtime-mode";
import { useRuntimePresetMenu } from "../runtime-preset-menu";
import { runtimeSpecFields } from "../runtime-spec-fields";
import type { AISpecRuntimeSpec } from "../SpecRuntimeEditor.model";
import {
  runtimeModelFromSpec,
  runtimeRows,
  withRuntimeRows,
} from "./model";
import type { PromptRunEditorProps } from "./types";

// The runtime bar's spec-level settings (permissions, commits, workspace
// fields) and its ⋮ menu (presets, the Advanced entry), shared by every row.
export function useRuntimeBarActions({
  props,
  models,
  families,
  runRuntime,
  onOpenSpec,
}: {
  props: PromptRunEditorProps;
  models: ChatModel[];
  families: SpecRuntimeFamily[];
  runRuntime: Pick<AISpecRuntimeSpec, "model" | "mode">;
  onOpenSpec: () => void;
}): { actions: RuntimeBarActionsProps; dialogs: ReactNode } {
  const {
    value,
    onChange,
    presets,
    onCreatePreset,
    specSections,
    specTabs,
    advancedLabel = "Advanced",
    hideSource = false,
  } = props;
  const spec = value.spec ?? {};
  const visibleSections = specSections && new Set(specSections);
  const presetMenu = useRuntimePresetMenu({
    value: { spec, presets: value.presets ?? [] },
    presets: presets ?? [],
    onCreatePreset,
    onChange: (next) => {
      const updated = { ...value, spec: next.spec, presets: next.presets };
      onChange(
        value.runtimes?.length && next.spec !== spec
          ? withRuntimeRows(updated, [
              runtimeModelFromSpec(next.spec),
              ...runtimeRows(value).slice(1),
            ])
          : updated,
      );
    },
  });
  const actions: RuntimeBarActionsProps = {
    fields: runtimeSpecFields({
      value: spec,
      families,
      models,
      effectiveMode: runRuntime.mode,
      effectiveModel: runRuntime.model,
      onChange: (next) => onChange({ ...value, spec: next }),
    }).filter((field) => {
      if (hideSource && field.id === "setup.checkout.worktree.mode") {
        return false;
      }
      const section =
        field.id === "permissions.mode"
          ? "permissions"
          : field.id === "workflow.commits"
            ? "commit"
            : "workspace";
      return !visibleSections || visibleSections.has(section);
    }),
    menu: [
      ...(presets !== undefined || onCreatePreset ? presetMenu.menu : []),
      ...(specTabs
        ? []
        : [{ label: advancedLabel, icon: UiGearSix, onSelect: onOpenSpec }]),
    ],
  };
  return { actions, dialogs: presetMenu.dialogs };
}
