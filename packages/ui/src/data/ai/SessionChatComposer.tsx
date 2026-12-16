import type { ReactNode } from "react";
import { Button } from "../../components/button";
import { UiCheck } from "../../icons";
import { DropdownMenu } from "../../overlay/DropdownMenu";
import { PromptInput, type PromptInputProps } from "../chat/PromptInput";
import { QueuedMessages } from "../chat/QueuedMessages";
import { CLAUDE_PERMISSION_MODE_OPTIONS } from "../chat/types";
import { Icon } from "../Icon";
import { sessionSubmitVariant } from "./sessionSubmitVariant";
import { sessionTone } from "./session-tones";
import { permissionModeVisual } from "./SpecRuntimeEditor/permission-mode-visuals";
import type { SpecPermissionMode } from "./SpecRuntimeEditor.model";

export type SessionChatCapabilities = {
  interrupt: boolean;
  steer: boolean;
  followUp: boolean;
  resume: boolean;
  /** True when the live run's runtime can switch permission posture mid-session. */
  setPermissionMode?: boolean;
};

export type SessionChatQueuedMessage = {
  messageId: string;
  text: string;
};

export type SessionChatComposerProps = {
  status: "starting" | "running" | "interrupting" | "idle" | "stopping";
  capabilities: SessionChatCapabilities;
  queued?: SessionChatQueuedMessage[];
  error?: string;
  /** Disables the input and shows this reason in it (e.g. while the session
   *  it continues is still loading, or could not be read). */
  disabledReason?: string;
  onSubmit: (text: string) => ReturnType<PromptInputProps["onSubmit"]>;
  onInterrupt?: () => void;
  toolbar?: ReactNode;
  inputAccessory?: ReactNode;
  className?: string;
  /** Current permission posture, when the host tracks one for this session. */
  permissionMode?: SpecPermissionMode;
  /** Modes the run's runtime honours, canonical order. */
  permissionModes?: SpecPermissionMode[];
  /** Agent family ("claude", "codex", "gemini") whose vocabulary labels the modes. */
  permissionFamily?: string;
  /** Omit to render the picker read-only. */
  onPermissionModeChange?: (mode: SpecPermissionMode) => void;
};

const EMPTY_QUEUE: SessionChatQueuedMessage[] = [];

export function SessionChatComposer({
  status,
  capabilities,
  queued = EMPTY_QUEUE,
  error,
  disabledReason,
  onSubmit,
  onInterrupt,
  toolbar,
  inputAccessory,
  className,
  permissionMode,
  permissionModes,
  permissionFamily,
  onPermissionModeChange,
}: SessionChatComposerProps) {
  const active = status === "running" || status === "interrupting";
  const canSubmitWhileActive = capabilities.steer || capabilities.followUp;
  const transitioning = status !== "idle" && status !== "running";
  const disabled =
    disabledReason !== undefined ||
    transitioning ||
    (status === "running" && !canSubmitWhileActive);

  return (
    <div className={className}>
      <QueuedMessages messages={queued} />
      {error && (
        <div className="mb-density-2 text-xs text-destructive">{error}</div>
      )}
      <PromptInput
        status={active ? "streaming" : "ready"}
        disabled={disabled}
        disabledReason={disabledReason}
        allowSubmitWhileStreaming={canSubmitWhileActive}
        stopLabel="Interrupt"
        submitVariant={sessionSubmitVariant(status, capabilities)}
        placeholder={
          status === "idle" ? "Continue this session…" : "Add a follow-up…"
        }
        onSubmit={(text) => onSubmit(text)}
        inputAccessory={
          <>
            {inputAccessory}
            <PermissionModePicker
              mode={permissionMode}
              modes={permissionModes}
              family={permissionFamily}
              readOnly={transitioning}
              onChange={onPermissionModeChange}
            />
          </>
        }
        toolbar={toolbar}
        onStop={
          capabilities.interrupt && status === "running"
            ? onInterrupt
            : undefined
        }
      />
    </div>
  );
}

function PermissionModePicker({
  mode,
  modes,
  family,
  readOnly,
  onChange,
}: {
  mode: SpecPermissionMode | undefined;
  modes: SpecPermissionMode[] | undefined;
  family: string | undefined;
  readOnly: boolean;
  onChange: SessionChatComposerProps["onPermissionModeChange"];
}) {
  if (!mode || !modes?.length) return null;
  const visual = permissionModeVisual(family, mode);
  const name = `Permission mode: ${visual.label}`;
  return (
    <DropdownMenu
      align="right"
      menuLabel="Permission mode"
      trigger={
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={name}
          title={name}
          disabled={readOnly || !onChange}
          className="[&_svg]:size-5"
        >
          <Icon
            icon={visual.icon}
            className={`size-5 ${sessionTone(visual.tone).text}`}
          />
        </Button>
      }
      items={modes.map((candidate) => {
        const option = permissionModeVisual(family, candidate);
        const description = descriptionFor(family, candidate);
        return {
          label: (
            <span className="inline-flex w-full items-center gap-2">
              {option.label}
              {candidate === mode && (
                <span data-current-mode className="ml-auto inline-flex">
                  <Icon
                    icon={UiCheck}
                    title="Current mode"
                    className="size-3.5"
                  />
                </span>
              )}
            </span>
          ),
          icon: option.icon,
          iconClassName: sessionTone(option.tone).text,
          ...(description ? { title: description } : {}),
          onSelect: () => onChange?.(candidate),
        };
      })}
    />
  );
}

// The option descriptions document Claude's postures, so other families get none.
function descriptionFor(
  family: string | undefined,
  mode: SpecPermissionMode,
): string | undefined {
  if (family && family !== "claude") return undefined;
  return CLAUDE_PERMISSION_MODE_OPTIONS.find((option) => option.value === mode)
    ?.description;
}
