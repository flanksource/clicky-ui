import type { ReactNode } from "react";
import type { JsonSchemaObject } from "../../../components/json-schema-form-types";
import type { FixtureFenceSchemas } from "../../FixtureEditor/types";
import type {
  AttachmentLimits,
  AttachmentUploadAdapter,
} from "../../chat/attachment-upload";
import type { ChatModel, ToolMeta } from "../../chat/types";
import type { SpecRuntimeFamily } from "../../runtime/runtime-mode";
import type { SpecRuntimeSandboxCreateConfig } from "../SandboxCreateWizard.model";
import type { SpecRuntimeCLIOptions } from "../SpecRuntimeEditor/CLIArgsSection";
import type {
  SpecRuntimeSandboxCatalog,
  SpecRuntimeSecretSelectorConfig,
  SpecRuntimeTab,
  SpecSectionId,
} from "../SpecRuntimeEditor/types";
import type { AISpecRuntimePermissionCatalog } from "../SpecRuntimeEditor.model";
import type {
  ResolvedRuntimeProfile,
  ResolvedRuntimeSpec,
  RuntimePreset,
  RuntimeProfile,
  RuntimeProfileResolveRequest,
} from "../runtime-profile";
import type { AIPromptRunValue, AISpecRuntimeModel } from "./model";

export type PromptRunEditorProps = {
  value: AIPromptRunValue;
  onChange: (value: AIPromptRunValue) => void;
  models?: ChatModel[] | undefined;
  families?: SpecRuntimeFamily[] | undefined;
  tools?: ToolMeta[] | undefined;
  permissionCatalog?: AISpecRuntimePermissionCatalog | undefined;
  secretSelector?: SpecRuntimeSecretSelectorConfig | undefined;
  cliOptions?: SpecRuntimeCLIOptions | undefined;
  /** Runner schemas keyed by fixture kind or fence info, used by the verification editor. */
  fixtureSchemas?: FixtureFenceSchemas | undefined;
  /** Sandbox adapter catalog; enables the spec editor's Sandbox section. */
  sandboxCatalog?: SpecRuntimeSandboxCatalog | undefined;
  /** Runtime bar offers only API modes and the catalog's substrate workspaces. */
  hosted?: boolean | undefined;
  /**
   * Drops the runtime bar's Source (worktree) setting, for a host that edits
   * `spec.setup` with its own control. The value is left as it is.
   */
  hideSource?: boolean | undefined;
  /** Host-owned sandbox creation and credential-reference adapter. */
  sandboxCreate?: SpecRuntimeSandboxCreateConfig | undefined;
  reasoningEfforts?: string[] | undefined;
  /**
   * Runtimes the operator ran recently, newest first, listed under the runtime
   * bar (see `recordRecentRuntimes`). A chip replaces the single runtime or adds
   * a multi-model row.
   */
  recentRuntimes?: readonly AISpecRuntimeModel[] | undefined;

  /** An empty properties map hides Variables. Omit the schema for free-form JSON. */
  variablesSchema?: JsonSchemaObject | undefined;
  /** Fires false while raw-JSON variables fail to parse; always true with a schema. */
  onVariablesValidityChange?: ((valid: boolean) => void) | undefined;

  /** Host-supplied editor for the `prompt.user` override; defaults to a textarea. */
  promptEditor?: ReactNode | undefined;
  promptLabel?: string | undefined;
  promptPlaceholder?: string | undefined;
  enableAttachments?: boolean | undefined;
  attachmentUpload?: AttachmentUploadAdapter | undefined;
  attachmentLimits?: AttachmentLimits | undefined;

  /** Extra fields injected inside the Runtime block, below the runtime rows. */
  children?: ReactNode | undefined;
  header?: ReactNode | undefined;
  footer?: ReactNode | undefined;
  className?: string | undefined;

  /** Label of the runtime bar's ⋮ entry that opens the full spec modal. */
  advancedLabel?: string | undefined;
  specModalTitle?: string | undefined;
  /** Restrict which SpecRuntimeEditor sections the "Advanced" modal shows. */
  specSections?: readonly SpecSectionId[] | undefined;
  /**
   * Replaces the "Advanced" modal with inline tabs of spec sections (see
   * `SPEC_RUNTIME_TABS`), led by a tab holding Variables and the prompt.
   */
  specTabs?: readonly SpecRuntimeTab[] | undefined;

  /** @deprecated Profiles are no longer exposed by the prompt editor. */
  profiles?: RuntimeProfile[] | undefined;
  /** Available presets for direct ordered run selection. */
  presets?: RuntimePreset[] | undefined;
  /** Persist a preset captured from the runtime bar. */
  onCreatePreset?:
    | ((draft: RuntimePreset) => Promise<RuntimePreset>)
    | undefined;
  onSaveProfile?:
    | ((profile: RuntimeProfile) => Promise<RuntimeProfile>)
    | undefined;
  onCreateProfile?:
    | ((profile: RuntimeProfile) => Promise<RuntimeProfile>)
    | undefined;
  onResolveProfile?:
    | ((
        request: RuntimeProfileResolveRequest,
      ) => Promise<ResolvedRuntimeProfile>)
    | undefined;
  /** The last render's resolved spec and layer trace. */
  resolution?: ResolvedRuntimeSpec | undefined;
};
