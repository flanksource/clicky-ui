import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "../../../components/button";
import { SegmentedControl } from "../../../components/SegmentedControl";
import { UiRobotAi } from "../../../icons";
import { cn } from "../../../lib/utils";
import { Modal } from "../../../overlay/Modal";
import { providerIcon, type ProviderGlyph } from "../../chat/provider-icons";
import type { ChatModel } from "../../chat/types";
import { SpecRuntimeEditor } from "../SpecRuntimeEditor";
import { SpecRuntimeBar } from "../SpecRuntimeBar";
import type { SpecSectionId } from "../SpecRuntimeEditor/types";
import type { AISpecRuntimeValue } from "../SpecRuntimeEditor.model";
import {
  SPEC_RUNTIME_FAMILIES,
  type SpecRuntimeFamily,
} from "../../runtime/runtime-mode";
import {
  promptPreviewText,
  promptRuntimeValueToPayload,
  specToPromptRuntimeValue,
} from "./prompt-runtime";
import { PromptSourceRepair } from "./PromptSourceRepair";
import {
  isValidPromptSpecDetail,
  type PromptPickerValue,
  type PromptSpecDetail,
  type PromptSpecSavePayload,
  type ValidPromptSpecDetail,
} from "./types";

export type PromptPickerFieldProps = {
  value?: PromptPickerValue | undefined;
  onChange: (value: PromptPickerValue | undefined) => void;
  title: string;
  description?: string | undefined;
  loadDetail: () => Promise<PromptSpecDetail>;
  saveDetail: (payload: PromptSpecSavePayload) => Promise<PromptSpecDetail>;
  models?: ChatModel[] | undefined;
  families?: SpecRuntimeFamily[] | undefined;
  sections?: readonly SpecSectionId[] | undefined;
  sources?: readonly [PromptSource, ...PromptSource[]] | undefined;
  className?: string | undefined;
  disabled?: boolean | undefined;
};

export type SpecEditorDialogProps = {
  open: boolean;
  title: string;
  detail: ValidPromptSpecDetail;
  modelError?: string | undefined;
  saveDetail: (payload: PromptSpecSavePayload) => Promise<PromptSpecDetail>;
  onClose: () => void;
  onSaved: (detail: PromptSpecDetail) => void;
  models?: ChatModel[] | undefined;
  families?: SpecRuntimeFamily[] | undefined;
  sections?: readonly SpecSectionId[] | undefined;
  sources?: readonly [PromptSource, ...PromptSource[]] | undefined;
};

export type PromptSource = "inline" | "file";

const DEFAULT_SECTIONS: readonly SpecSectionId[] = [
  "model",
  "prompt",
  "workspace",
  "permissions",
  "environment",
  "cli",
];

const SOURCE_OPTIONS: Array<{ id: PromptSource; label: string }> = [
  { id: "inline", label: "Inline" },
  { id: "file", label: "File" },
];
const DEFAULT_SOURCES: readonly [PromptSource, ...PromptSource[]] = [
  "inline",
  "file",
];

const DefaultModelIcon: ProviderGlyph = ({ className }) => (
  <UiRobotAi className={className} />
);

// A mode id is the shortcut. The suffix match this replaces (`-${shortcut}`)
// only ever fired on the composite adapter ids — "claude-agent" ending in
// "-agent" — which no longer exist.
function runtimeModeMatchesShortcut(
  mode: { id: string },
  shortcut: string,
): boolean {
  return mode.id === shortcut;
}

function resolveModelShortcut(
  detail: PromptSpecDetail,
  models: ChatModel[] | undefined,
  families: SpecRuntimeFamily[] | undefined,
): PromptSpecDetail {
  if (!isValidPromptSpecDetail(detail)) return detail;
  const value = detail.spec.model;
  if (typeof value !== "string") return detail;

  const parts = value.split(":").map((part) => part.trim());
  if (parts.length < 2 || parts.length > 3) return detail;
  const [prefix, alias, effort] = parts;
  if (!prefix) return detail;
  const mode = prefix === "sdk" ? "agent" : prefix;
  const runtimeFamilies = families ?? SPEC_RUNTIME_FAMILIES;
  if (
    !runtimeFamilies.some((family) =>
      family.modes.some((item) => runtimeModeMatchesShortcut(item, mode)),
    )
  ) {
    return detail;
  }
  if (!alias || !models?.length) {
    throw new Error(`shortcut ${value} needs a model catalog`);
  }

  const model = modelForShortcut(value, alias, models);
  const specMode = modeForShortcut(value, mode, model, runtimeFamilies);
  if (
    effort &&
    model.supportedEfforts?.length &&
    !model.supportedEfforts.includes(effort)
  ) {
    throw new Error(`shortcut ${value} does not support effort ${effort}`);
  }

  return {
    ...detail,
    spec: {
      ...detail.spec,
      model: model.id,
      mode: specMode,
      ...(effort ? { effort } : {}),
    },
  };
}

function modelForShortcut(
  value: string,
  alias: string,
  models: ChatModel[],
): ChatModel {
  const normalizedAlias = alias.toLowerCase();
  const exact = models.filter((model) =>
    [model.id, model.label].some(
      (candidate) => candidate.toLowerCase() === normalizedAlias,
    ),
  );
  const matches = exact.length
    ? exact
    : models.filter(
        (model) =>
          model.id
            .toLowerCase()
            .split(/[\s/_.-]+/)
            .filter(Boolean)
            .at(-1) === normalizedAlias,
      );
  if (matches.length === 1) return matches[0]!;
  throw new Error(
    `model shortcut ${JSON.stringify(value)} matched ${
      matches.length
    } catalog models`,
  );
}

function modeForShortcut(
  value: string,
  mode: string,
  model: ChatModel,
  families: SpecRuntimeFamily[],
): string {
  const modes = new Set(
    families.flatMap((family) =>
      family.modes
        .filter(
          (item) =>
            runtimeModeMatchesShortcut(item, mode) &&
            family.provider === model.provider,
        )
        .map((item) => item.id),
    ),
  );
  if (modes.size === 1) return [...modes][0]!;
  throw new Error(
    `model shortcut ${JSON.stringify(value)} matched ${modes.size} runtime modes`,
  );
}

export function PromptPickerField({
  value: _value,
  onChange,
  title,
  description,
  loadDetail,
  saveDetail,
  models,
  families,
  sections,
  sources = DEFAULT_SOURCES,
  className,
  disabled,
}: PromptPickerFieldProps) {
  const [loaded, setDetail] = useState<PromptSpecDetail | null>(null);
  const { detail, modelError } = useMemo(() => {
    try {
      return { detail: loaded && resolveModelShortcut(loaded, models, families) };
    } catch (err) {
      return { detail: loaded, modelError: err instanceof Error ? err.message : String(err) };
    }
  }, [loaded, models, families]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => {
    setError("");
    void loadDetail()
      .then(setDetail)
      .catch((err: unknown) => {
        setDetail(null);
        setError(err instanceof Error ? err.message : "failed to load prompt");
      });
  }, [loadDetail]);

  useEffect(() => {
    load();
  }, [load]);

  const model = useMemo(() => modelDisplay(detail, models), [detail, models]);
  const prompt = promptPreviewText(detail);
  const rowTitle = [title, description, prompt].filter(Boolean).join("\n");
  // A parse error is rendered data, not a load failure: it keeps the row
  // actionable so the raw source can be repaired. Only a genuine load failure
  // (no detail) disables the row.
  const parseError = detail?.parseError ?? "";
  const shownError = error || parseError || modelError;
  const isDisabled = disabled || !detail;

  const onSaved = (next: PromptSpecDetail) => {
    setDetail(next);
    if (next.source === "default") {
      onChange(undefined);
    } else {
      onChange(
        next.source === "file"
          ? { file: next.path ?? "" }
          : { inline: next.raw },
      );
    }
    setEditing(false);
  };

  const Glyph = model.icon;

  return (
    <div className={cn("w-full min-w-0 max-w-full overflow-hidden", className)}>
      <button
        type="button"
        className={cn(
          "flex h-9 w-full min-w-0 max-w-full items-center gap-2 overflow-hidden rounded-md border border-border bg-background px-2 text-left text-sm transition-colors",
          "hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "disabled:cursor-not-allowed disabled:opacity-60",
          shownError && "border-destructive/40 text-destructive",
        )}
        title={shownError || rowTitle}
        aria-label={`Edit prompt ${title}`}
        disabled={isDisabled}
        onClick={() => setEditing(true)}
      >
        <Glyph className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 max-w-[40%] flex-none truncate font-medium text-foreground">
          {shownError ? "Prompt error" : model.label}
        </span>
        <span className="h-4 w-px shrink-0 bg-border" aria-hidden="true" />
        <span className="min-w-0 basis-0 flex-1 truncate text-muted-foreground">
          {shownError || (detail ? prompt : "Loading prompt...")}
        </span>
      </button>

      {editing &&
        detail &&
        (isValidPromptSpecDetail(detail) ? (
          <SpecEditorDialog
            modelError={modelError}
            open={editing}
            title={title}
            detail={detail}
            saveDetail={saveDetail}
            onClose={() => setEditing(false)}
            onSaved={onSaved}
            models={models}
            families={families}
            sections={sections}
            sources={sources}
          />
        ) : (
          <PromptSourceRepair
            open={editing}
            title={title}
            detail={detail}
            saveDetail={saveDetail}
            onClose={() => setEditing(false)}
            onSaved={onSaved}
          />
        ))}
    </div>
  );
}

export function SpecEditorDialog({
  open,
  title,
  detail,
  modelError,
  saveDetail,
  onClose,
  onSaved,
  models,
  families,
  sections = DEFAULT_SECTIONS,
  sources = DEFAULT_SOURCES,
}: SpecEditorDialogProps) {
  const [value, setValue] = useState<AISpecRuntimeValue>(() =>
    specToPromptRuntimeValue(detail.spec, detail.body),
  );
  const unresolved = value.model === detail.spec.model && modelError;
  const selectedSource = detail.source === "file" ? "file" : "inline";
  const initialSource = sources.includes(selectedSource)
    ? selectedSource
    : sources[0];
  const sourceOptions = SOURCE_OPTIONS.filter((option) =>
    sources.includes(option.id),
  );
  const [source, setSource] = useState<PromptSource>(initialSource);
  const [path, setPath] = useState(detail.path ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValue(specToPromptRuntimeValue(detail.spec, detail.body));
    setSource(initialSource);
    setPath(detail.path ?? "");
    setError("");
  }, [detail, initialSource, open]);

  if (!open) return null;

  const dirty =
    JSON.stringify(value) !==
      JSON.stringify(specToPromptRuntimeValue(detail.spec, detail.body)) ||
    source !== initialSource ||
    path !== (detail.path ?? "");

  async function save() {
    setSaving(true);
    setError("");
    const { spec, body } = promptRuntimeValueToPayload(value);
    try {
      const next = await saveDetail({
        source,
        path: source === "file" ? path : undefined,
        spec,
        body,
        baseRaw: detail.raw,
      });
      onSaved(next);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "save failed");
    } finally {
      setSaving(false);
    }
  }

  async function resetDefault() {
    setSaving(true);
    setError("");
    try {
      const next = await saveDetail({ source: "default", baseRaw: detail.raw });
      onSaved(next);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "reset failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      confirmClose={dirty}
      title={`Edit prompt · ${title}`}
      size="2xl"
      className="h-[92vh]"
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            {error ? (
              <span className="whitespace-pre-wrap text-sm text-destructive">
                {error}
              </span>
            ) : detail.source !== "default" ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetDefault}
                disabled={saving}
              >
                Reset to default
              </Button>
            ) : null}
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={save}
              disabled={saving || !!unresolved || (source === "file" && path.trim() === "")}
            >
              {saving ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          {sourceOptions.length > 1 && (
            <>
              <span className="text-xs font-medium text-muted-foreground">
                Save to
              </span>
              <SegmentedControl
                size="sm"
                value={source}
                options={sourceOptions}
                onChange={setSource}
                aria-label="Save location"
              />
            </>
          )}
          {source === "file" && (
            <input
              type="text"
              className="flex-1 rounded-md border border-border bg-background p-1.5 font-mono text-xs"
              value={path}
              placeholder="./prompts/my-prompt.prompt"
              spellCheck={false}
              onChange={(event) => setPath(event.currentTarget.value)}
            />
          )}
        </div>

        {unresolved && (
          <p role="alert" className="text-sm text-destructive">
            {unresolved}. Select a model or clear the override to inherit the default.
          </p>
        )}
        <SpecRuntimeEditor
          value={value}
          onChange={setValue}
          models={models}
          families={families}
          sections={sections}
          showHeader={false}
          beforeSections={
            <SpecRuntimeBar
              value={value}
              onChange={setValue}
              models={models}
              families={families}
              sections={sections}
            />
          }
        />
      </div>
    </Modal>
  );
}

function modelDisplay(
  detail: PromptSpecDetail | null,
  models: ChatModel[] | undefined,
): { label: string; icon: ProviderGlyph } {
  const modelValue = detail?.spec?.model;
  const modelID =
    typeof modelValue === "string" && modelValue.trim()
      ? modelValue.trim()
      : "";
  const matched = models?.find(
    (model) => model.id === modelID || model.label === modelID,
  );
  const provider = matched?.provider ?? inferProvider(modelID);
  return {
    label: matched?.label ?? (modelID || "Default model"),
    icon: providerIcon(provider) ?? DefaultModelIcon,
  };
}

function inferProvider(modelID: string): string | undefined {
  const model = modelID.toLowerCase();
  if (!model) return undefined;
  if (model.includes("claude") || model.includes("anthropic"))
    return "anthropic";
  if (model.includes("gemini") || model.includes("google")) return "gemini";
  if (
    model.includes("openai") ||
    model.includes("gpt") ||
    model.includes("codex") ||
    /^o\d/.test(model)
  ) {
    return "openai";
  }
  return undefined;
}
