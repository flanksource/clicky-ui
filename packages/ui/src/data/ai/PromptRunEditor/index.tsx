import { useState } from "react";
import { SegmentedControl } from "../../../components/SegmentedControl";
import { cn } from "../../../lib/utils";
import { Modal } from "../../../overlay/Modal";
import { DEFAULT_REASONING_EFFORTS } from "../../chat/effort-icons";
import type { ChatModel, ToolMeta } from "../../chat/types";
import type { RuntimeBarActionsProps } from "../../runtime/RuntimeBarActions";
import {
  SPEC_RUNTIME_FAMILIES,
  type SpecRuntimeFamily,
  labelForMode,
} from "../../runtime/runtime-mode";
import {
  SpecRuntimeEditor,
  type SpecRuntimeEditorProps,
} from "../SpecRuntimeEditor";
import { authoredRuntimeSpec } from "../../../lib/runtime-profile-model";
import {
  modelModeOf,
  withModelMode,
  withIsolatorAvailability,
  withRecentRuntime,
  type AISpecRuntimeModel,
  type PromptRunModelMode,
} from "./model";
import { Block, PromptBlocks } from "./PromptBlocks";
import { RecentRuntimes } from "./RecentRuntimes";
import { RuntimeRows } from "./RuntimeRows";
import type { PromptRunEditorProps } from "./types";
import { useRuntimeBarActions } from "./useRuntimeBarActions";
import { workspacesFromSandboxCatalog } from "../sandbox-workspaces";

export type { PromptRunEditorProps } from "./types";

const MODEL_MODES: { id: PromptRunModelMode; label: string }[] = [
  { id: "single", label: "Single model" },
  { id: "multi", label: "Multi-model" },
];

const EMPTY_MODELS: ChatModel[] = [];
const EMPTY_TOOLS: ToolMeta[] = [];
const EMPTY_RECENT_RUNTIMES: readonly AISpecRuntimeModel[] = [];

function resolveRunRuntime({
  value,
  presets,
  resolution,
}: PromptRunEditorProps) {
  return (
    resolution?.spec ??
    authoredRuntimeSpec(
      {
        id: "selection",
        name: "Selection",
        spec: value.spec ?? {},
        presets: value.presets ?? [],
      },
      presets ?? [],
    )
  );
}

function specEditorPropsOf(
  props: PromptRunEditorProps,
  derived: {
    models: ChatModel[];
    families: SpecRuntimeFamily[];
    tools: ToolMeta[];
    runRuntime: ReturnType<typeof resolveRunRuntime>;
  },
): SpecRuntimeEditorProps {
  const {
    value,
    onChange,
    permissionCatalog,
    secretSelector,
    cliOptions,
    fixtureSchemas,
    sandboxCatalog,
    sandboxCreate,
  } = props;
  return {
    value: value.spec ?? {},
    onChange: (next) => onChange({ ...value, spec: next }),
    models: derived.models,
    families: derived.families,
    tools: derived.tools,
    effectiveModel: derived.runRuntime.model,
    effectiveMode: derived.runRuntime.mode,
    ...(permissionCatalog ? { permissionCatalog } : {}),
    ...(secretSelector ? { secretSelector } : {}),
    ...(cliOptions ? { cliOptions } : {}),
    ...(fixtureSchemas ? { fixtureSchemas } : {}),
    ...(sandboxCatalog ? { sandboxCatalog } : {}),
    ...(sandboxCreate ? { sandboxCreate } : {}),
  };
}

function RuntimeBlock({
  props,
  models,
  families,
  runRuntime,
  actions,
}: {
  props: PromptRunEditorProps;
  models: ChatModel[];
  families: SpecRuntimeFamily[];
  runRuntime: ReturnType<typeof resolveRunRuntime>;
  actions: RuntimeBarActionsProps;
}) {
  const {
    value,
    onChange,
    sandboxCatalog,
    children,
    hosted = false,
    reasoningEfforts = DEFAULT_REASONING_EFFORTS,
    recentRuntimes = EMPTY_RECENT_RUNTIMES,
  } = props;
  const workspaces = withIsolatorAvailability(
    workspacesFromSandboxCatalog(sandboxCatalog),
    value.spec,
  );
  return (
    <Block title="Runtime">
      <RuntimeRows
        value={value}
        onChange={onChange}
        models={models}
        families={families}
        reasoningEfforts={reasoningEfforts}
        effectiveRuntime={runRuntime}
        actions={actions}
        workspaces={workspaces}
        hosted={hosted}
      />
      <RecentRuntimes
        runtimes={recentRuntimes}
        models={models}
        families={families}
        onSelect={(runtime) =>
          onChange(withRecentRuntime(value, runtime, workspaces))
        }
      />
      {children}
    </Block>
  );
}

function PromptAndSpec({
  props,
  models,
  specEditorProps,
}: {
  props: PromptRunEditorProps;
  models: ChatModel[];
  specEditorProps: SpecRuntimeEditorProps;
}) {
  const {
    value,
    onChange,
    specTabs,
    variablesSchema,
    onVariablesValidityChange,
    promptEditor,
    promptLabel = "User prompt",
    promptPlaceholder = "Override the rendered user prompt",
    enableAttachments = false,
    attachmentUpload,
    attachmentLimits,
  } = props;
  const promptBlocks = (
    <PromptBlocks
      value={value}
      onChange={onChange}
      models={models}
      variablesSchema={variablesSchema}
      onVariablesValidityChange={onVariablesValidityChange}
      promptEditor={promptEditor}
      promptLabel={promptLabel}
      promptPlaceholder={promptPlaceholder}
      enableAttachments={enableAttachments}
      attachmentUpload={attachmentUpload}
      attachmentLimits={attachmentLimits}
    />
  );
  if (!specTabs) return promptBlocks;
  return (
    <SpecRuntimeEditor
      {...specEditorProps}
      tabs={[
        {
          id: "prompt",
          label: promptLabel,
          content: (
            <div className="grid grid-cols-1 gap-density-4">{promptBlocks}</div>
          ),
        },
        ...specTabs,
      ]}
      showHeader={false}
      promptVariant="system"
    />
  );
}

function SpecModal({
  props,
  families,
  specEditorProps,
  open,
  onClose,
}: {
  props: PromptRunEditorProps;
  families: SpecRuntimeFamily[];
  specEditorProps: SpecRuntimeEditorProps;
  open: boolean;
  onClose: () => void;
}) {
  const { value, specSections, specModalTitle = "Runtime spec" } = props;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={specModalTitle}
      size="full"
      closeOnEsc
      className="h-[95vh]"
    >
      <SpecRuntimeEditor
        {...specEditorProps}
        {...(specSections ? { sections: specSections } : {})}
        onSave={onClose}
        onCancel={onClose}
        saveLabel="Done"
        footerStatus={labelForMode(value.spec?.mode, families)}
      />
    </Modal>
  );
}

// The inline "prompt + variables + runtime" composer shared by captain's prompt
// workbench and gavel's todo run dialog. It edits Captain's complete prompt-run
// request without making hosts project that contract into editor-specific state.
// Hosts should mount it with a `key` per prompt/todo so internal draft state
// (raw-JSON text, modal open, active tab) resets on selection change.
export function PromptRunEditor(props: PromptRunEditorProps) {
  const { value, onChange, header, footer, className, specTabs, specSections } =
    props;
  if (specTabs && specSections) {
    throw new Error(
      "PromptRunEditor: pass either specSections or specTabs, not both",
    );
  }
  const [specOpen, setSpecOpen] = useState(false);
  const models = props.models ?? EMPTY_MODELS;
  const families = props.families ?? SPEC_RUNTIME_FAMILIES;
  const tools = props.tools ?? EMPTY_TOOLS;
  const runRuntime = resolveRunRuntime(props);
  const { actions, dialogs } = useRuntimeBarActions({
    props,
    models,
    families,
    runRuntime,
    onOpenSpec: () => setSpecOpen(true),
  });
  const specEditorProps = specEditorPropsOf(props, {
    models,
    families,
    tools,
    runRuntime,
  });

  return (
    <div className={cn("grid grid-cols-1 gap-density-4", className)}>
      <SegmentedControl
        aria-label="Model mode"
        size="sm"
        value={modelModeOf(value)}
        options={MODEL_MODES}
        onChange={(mode) => onChange(withModelMode(value, mode))}
        className="w-fit"
      />
      {header}
      <RuntimeBlock
        props={props}
        models={models}
        families={families}
        runRuntime={runRuntime}
        actions={actions}
      />
      <PromptAndSpec
        props={props}
        models={models}
        specEditorProps={specEditorProps}
      />
      {footer}
      {dialogs}
      {!specTabs && (
        <SpecModal
          props={props}
          families={families}
          specEditorProps={specEditorProps}
          open={specOpen}
          onClose={() => setSpecOpen(false)}
        />
      )}
    </div>
  );
}
