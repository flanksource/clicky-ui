import { Button } from "../../../components/button";
import { useArrayRows } from "../../../components/json-schema-form-array-rows";
import { setIndex } from "../../../lib/collections";
import { useContainerWiderThan } from "../../../hooks/use-container-width";
import { UiAdd, UiTrash } from "../../../icons";
import { Icon } from "../../Icon";
import type { ChatModel } from "../../chat/types";
import { RuntimeBar } from "../../runtime/RuntimeBar";
import { RuntimeSegment } from "../../runtime/RuntimeBarSegment";
import { budgetField, timeoutField } from "../../runtime/RuntimeBar.fields";
import { withBudgetLimit } from "../../runtime/RuntimeBar.limits";
import {
  RuntimeBarActions,
  type RuntimeBarActionsProps,
} from "../../runtime/RuntimeBarActions";
import {
  sandboxOf,
  withWorkspaceSandbox,
  withoutWorkspaceSandbox,
  workspaceForSandbox,
  type RuntimeBarWorkspace,
} from "../../runtime/RuntimeBar.workspace";
import type { SpecRuntimeFamily } from "../../runtime/runtime-mode";
import type { AISpecRuntimeValue } from "../SpecRuntimeEditor.model";
import {
  modelModeOf,
  runtimeWorkspaceError,
  runtimeRows,
  singleRuntimeOf,
  withRuntimeRows,
  withSingleRuntime,
  type AIPromptRunValue,
} from "./model";

// Below this the bar's identity and settings sections already fill a row, so
// inline action fields would force a third. Measured on the row wrapper, which
// fills the column independently of what the bar renders. Tune in the browser
// at captain's narrow left column and gavel's 2xl dialog.
const RUNTIME_ACTIONS_INLINE_MIN_PX = 560;

// Single model: one bar that also owns the run's timeout and max cost.
// Multi-model: one bar per comparison runtime; limits stay shared in the spec.
export function RuntimeRows({
  value,
  onChange,
  models,
  families,
  reasoningEfforts,
  effectiveRuntime,
  actions,
  workspaces,
  hosted = false,
}: {
  value: AIPromptRunValue;
  onChange: (value: AIPromptRunValue) => void;
  models: ChatModel[];
  families: SpecRuntimeFamily[];
  reasoningEfforts: string[];
  effectiveRuntime: AISpecRuntimeValue;
  /** Spec-level run settings; rendered once regardless of the row count. */
  actions?: RuntimeBarActionsProps | undefined;
  /** Substrate workspaces for the run's shared sandbox. */
  workspaces: RuntimeBarWorkspace[];
  hosted?: boolean | undefined;
}) {
  const { ref, wider } = useContainerWiderThan(RUNTIME_ACTIONS_INLINE_MIN_PX);
  const { rows: keyed, rememberRows } = useArrayRows(value.runtimes);
  const shared = {
    models,
    families,
    reasoningEfforts,
    effectiveModel: effectiveRuntime.model,
    effectiveMode: effectiveRuntime.mode,
    hosted,
  };

  if (modelModeOf(value) === "single") {
    return (
      <div
        ref={ref}
        role="group"
        aria-label="Runtime 1"
        className="flex min-w-0 items-center"
      >
        <RuntimeBar
          {...shared}
          workspaces={workspaces}
          effectiveSandbox={sandboxOf(effectiveRuntime)}
          value={singleRuntimeOf(value)}
          onChange={(next) => onChange(withSingleRuntime(value, next))}
          showTimeout
          showCost
          ariaLabel="Runtime 1 controls"
          {...(actions ? { actions } : {})}
        />
      </div>
    );
  }

  const rows = runtimeRows(value);
  const spec = value.spec ?? {};
  const sharedActions: RuntimeBarActionsProps = {
    ...actions,
    fields: [
      ...(actions?.fields ?? []),
      budgetField({
        value: spec.budget?.cost,
        onChange: (cost) =>
          onChange({ ...value, spec: withBudgetLimit(spec, "cost", cost) }),
      }),
      timeoutField({
        value: spec.budget?.timeout,
        onChange: (timeout) =>
          onChange({
            ...value,
            spec: withBudgetLimit(spec, "timeout", timeout),
          }),
      }),
    ],
  };
  return (
    <div ref={ref} className="grid grid-cols-1 gap-density-2">
      {rows.map((runtime, index) => {
        const key = keyed[index]?.key;
        if (key === undefined) {
          throw new Error(`Runtime row ${index + 1} has no stable key`);
        }
        return (
        <div
          key={key}
          role="group"
          aria-label={`Runtime ${index + 1}`}
          className="flex min-w-0 items-center gap-density-2"
        >
          <RuntimeBar
            {...shared}
            value={runtime}
            onChange={(next) => {
              rememberRows(setIndex(keyed, index, { item: next, key }));
              onChange(
                withRuntimeRows(
                  value,
                  rows.map((item, itemIndex) =>
                    itemIndex === index ? next : item,
                  ),
                ),
              );
            }}
            ariaLabel={`Runtime ${index + 1} controls`}
          />
          {rows.length > 2 && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Remove runtime ${index + 1}`}
              onClick={() =>
                onChange(
                  withRuntimeRows(
                    value,
                    rows.filter((_, itemIndex) => itemIndex !== index),
                  ),
                )
              }
            >
              <Icon icon={UiTrash} className="size-4" />
            </Button>
          )}
        </div>
        );
      })}
      {/* Spec-level, so it sits beside the rows rather than repeating in each. */}
      <SharedWorkspace
        value={value}
        effective={effectiveRuntime}
        models={models}
        families={families}
        workspaces={workspaces}
        onChange={onChange}
      />
      <RuntimeBarActions {...sharedActions} inline={wider} standalone />
      <Button
        size="sm"
        variant="outline"
        className="w-fit"
        aria-label="Add runtime"
        onClick={() =>
          onChange(
            withRuntimeRows(value, [
              ...rows,
              rows[0]?.mode ? { mode: rows[0].mode } : {},
            ]),
          )
        }
      >
        <Icon icon={UiAdd} className="size-4" />
        Add runtime
      </Button>
    </div>
  );
}

function SharedWorkspace({
  value, effective, models, families, workspaces, onChange,
}: {
  value: AIPromptRunValue;
  effective: AISpecRuntimeValue;
  models: ChatModel[];
  families: SpecRuntimeFamily[];
  workspaces: RuntimeBarWorkspace[];
  onChange: (value: AIPromptRunValue) => void;
}) {
  const workspace = workspaceForSandbox(workspaces, sandboxOf(effective));
  if (!workspace && workspaces.length === 0) return null;
  const spec = value.spec ?? {};
  const label = workspace?.label ?? workspace?.name ?? "Unspecified";
  const items = workspaces.map((option) => {
    const next = { ...value, spec: withWorkspaceSandbox(spec, option.name) };
    const reason = option.unavailableReason ?? runtimeWorkspaceError({
      value: next, effective: withWorkspaceSandbox(effective, option.name), workspaces, models, families,
    });
    return {
      label: option.label ?? option.name,
      onSelect: () => onChange(next),
      ...(reason ? { disabled: true, title: reason } : {}),
    };
  });
  if (workspaceForSandbox(workspaces, sandboxOf(spec)) && workspaces.length > 0) {
    items.unshift({ label: "Use default workspace", onSelect: () => onChange({ ...value, spec: withoutWorkspaceSandbox(spec) }) });
  }
  return (
    <div className="text-sm">
      {items.length > 0 ? (
        <RuntimeSegment menuLabel="Run workspace" title={`Run workspace — ${label}`} items={items}>
          Run workspace · {label}
        </RuntimeSegment>
      ) : <span>Run workspace · {label}</span>}
    </div>
  );
}
