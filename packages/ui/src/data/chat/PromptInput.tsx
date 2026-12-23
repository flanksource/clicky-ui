import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import { cn } from "../../lib/utils";
import { Button, type ButtonProps } from "../../components/button";
import { Icon, type StaticIconComponent } from "../Icon";
import { UiArrowUp, UiStop } from "../../icons";
import { AttachmentButton, AttachmentList } from "./Attachment";
import type {
  AttachmentLimits,
  AttachmentUploadAdapter,
} from "./attachment-upload";
import type { ChatStatus, FileUIPart } from "./types";

/** How the host will deliver the message on submit. Changes the send button's
 *  icon, style and tooltip; the accessible name stays "Send". */
export type PromptSubmitVariant = {
  /** Stable identifier, exposed as `data-delivery` on the button. */
  kind: string;
  icon: StaticIconComponent;
  variant?: ButtonProps["variant"];
  /** Tooltip and accessible description: what sending will do. */
  description: string;
};

const DEFAULT_SUBMIT_VARIANT: PromptSubmitVariant = {
  kind: "send",
  icon: UiArrowUp,
  variant: "default",
  description: "Send",
};

export type PromptInputProps = {
  /** Called with the trimmed text and any attachments when the user submits. */
  onSubmit: (text: string, files: FileUIPart[]) => void | Promise<boolean>;
  /** Called when the user stops an in-flight generation. */
  onStop?: (() => void) | undefined;
  /** Current chat status; drives the submit/stop button affordance. */
  status?: ChatStatus | undefined;
  allowSubmitWhileStreaming?: boolean | undefined;
  disabled?: boolean | undefined;
  /** Why the input is disabled. Shown in place of the placeholder (and as the
   *  tooltip) while `disabled`, so a locked input says why instead of just
   *  looking dead. Ignored while enabled. */
  disabledReason?: string | undefined;
  stopLabel?: string | undefined;
  /** Appearance of the send button for the way this message will be delivered. */
  submitVariant?: PromptSubmitVariant | undefined;
  placeholder?: string | undefined;
  /** Enables the attachment button and chips. */
  enableAttachments?: boolean | undefined;
  attachmentUpload?: AttachmentUploadAdapter | undefined;
  acceptedMediaTypes?: string[] | undefined;
  attachmentLimits?: AttachmentLimits | undefined;
  /** Text to seed the composer with, without submitting it. A new `id` re-seeds
   *  even when the text repeats, so picking the same suggestion twice works. */
  draft?: { id: number; text: string } | null | undefined;
  /** Toolbar content (e.g. model/effort selectors) rendered in the footer. */
  toolbar?: ReactNode;
  /** Compact host control rendered beside the textarea and submit button. */
  inputAccessory?: ReactNode;
  className?: string | undefined;
};

/** Auto-growing prompt textarea with a submit/stop button, optional attachment
 *  controls, and a toolbar slot (model/effort selectors). Enter submits;
 *  Shift+Enter inserts a newline; while streaming the button becomes a stop
 *  control. */
export function PromptInput({
  onSubmit,
  onStop,
  status,
  allowSubmitWhileStreaming = false,
  disabled = false,
  disabledReason,
  stopLabel = "Stop",
  submitVariant = DEFAULT_SUBMIT_VARIANT,
  placeholder = "What would you like to know?",
  enableAttachments = false,
  attachmentUpload,
  acceptedMediaTypes,
  attachmentLimits,
  draft,
  toolbar,
  inputAccessory,
  className,
}: PromptInputProps) {
  const [attachmentError, setAttachmentError] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isGenerating = status === "submitted" || status === "streaming";

  const { value, setValue, files, setFiles, canSubmit, submit, submitError } =
    usePromptDraft({
      onSubmit,
      disabled,
      isGenerating,
      allowSubmitWhileStreaming,
    });

  const seededDraftId = useRef<number | null>(null);
  useEffect(() => {
    if (!draft || seededDraftId.current === draft.id) return;
    seededDraftId.current = draft.id;
    setValue(draft.text);
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus();
    textarea.setSelectionRange(draft.text.length, draft.text.length);
  }, [draft, setValue, textareaRef]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  };

  const reason = disabled ? disabledReason : undefined;
  const { engaged, markInside } = useComposerEngagement();
  const collapsed = !engaged && !value && files.length === 0;

  return (
    <form
      onSubmit={handleSubmit}
      onFocusCapture={markInside}
      onPointerDownCapture={markInside}
      data-collapsed={collapsed}
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-input bg-background p-2",
        className,
      )}
    >
      {submitError && (
        <p role="alert" className="text-xs text-destructive">
          {submitError}
        </p>
      )}
      {enableAttachments && (
        <>
          <AttachmentList
            files={files}
            onRemove={(i) => setFiles((f) => f.filter((_, j) => j !== i))}
          />
          {attachmentError && (
            <p className="px-1 text-xs text-destructive">{attachmentError}</p>
          )}
        </>
      )}

      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={reason ?? placeholder}
          title={reason}
          disabled={disabled}
          rows={1}
          className="max-h-48 min-h-9 flex-1 resize-none bg-transparent px-1 py-1.5 text-sm outline-none placeholder:text-placeholder pointer-coarse:text-base"
        />
        {inputAccessory}
        <PromptActions
          isGenerating={isGenerating}
          allowSubmitWhileStreaming={allowSubmitWhileStreaming}
          onStop={onStop}
          stopLabel={stopLabel}
          submitVariant={submitVariant}
          canSubmit={canSubmit}
        />
      </div>

      <PromptFooter
        toolbar={toolbar}
        enableAttachments={enableAttachments}
        collapsed={collapsed}
        attachmentUpload={attachmentUpload}
        acceptedMediaTypes={acceptedMediaTypes}
        attachmentLimits={attachmentLimits}
        attachmentDisabled={attachmentDisabled(
          disabled,
          isGenerating,
          allowSubmitWhileStreaming,
        )}
        files={files}
        onAdd={(parts) => setFiles((current) => [...current, ...parts])}
        onError={setAttachmentError}
      />
    </form>
  );
}

function attachmentDisabled(
  disabled: boolean,
  isGenerating: boolean,
  allowSubmitWhileStreaming: boolean,
) {
  return disabled || (isGenerating && !allowSubmitWhileStreaming);
}

function PromptFooter({
  toolbar,
  enableAttachments,
  collapsed,
  attachmentUpload,
  acceptedMediaTypes,
  attachmentLimits,
  attachmentDisabled,
  files,
  onAdd,
  onError,
}: Pick<
  PromptInputProps,
  | "toolbar"
  | "enableAttachments"
  | "attachmentUpload"
  | "acceptedMediaTypes"
  | "attachmentLimits"
> & {
  collapsed: boolean;
  attachmentDisabled: boolean;
  files: FileUIPart[];
  onAdd: (files: FileUIPart[]) => void;
  onError: (error: string) => void;
}) {
  if (!toolbar && !enableAttachments) return null;
  return (
    <div
      className={cn("flex min-w-0 items-center gap-2", collapsed && "hidden")}
    >
      {enableAttachments && (
        <AttachmentButton
          onAdd={onAdd}
          disabled={attachmentDisabled}
          files={files}
          onError={onError}
          {...(attachmentUpload ? { upload: attachmentUpload } : {})}
          {...(acceptedMediaTypes ? { acceptedMediaTypes } : {})}
          {...(attachmentLimits ? { limits: attachmentLimits } : {})}
        />
      )}
      {toolbar}
    </div>
  );
}

// The composer stays expanded while focus or a pointer press lands inside it.
// React events bubble through portals, so the toolbar's popover menus count as
// inside; the document listeners run after React's root listener and collapse
// on anything that did not pass through the form first.
function useComposerEngagement() {
  const [engaged, setEngaged] = useState(false);
  const inside = useRef<Event | null>(null);
  const markInside = useCallback((e: SyntheticEvent) => {
    inside.current = e.nativeEvent;
    setEngaged(true);
  }, []);

  useEffect(() => {
    if (!engaged) return;
    const onDocumentEvent = (e: Event) => {
      if (e !== inside.current) setEngaged(false);
    };
    document.addEventListener("pointerdown", onDocumentEvent);
    document.addEventListener("focusin", onDocumentEvent);
    return () => {
      document.removeEventListener("pointerdown", onDocumentEvent);
      document.removeEventListener("focusin", onDocumentEvent);
    };
  }, [engaged]);

  return { engaged, markInside };
}

function usePromptDraft({
  onSubmit,
  disabled,
  isGenerating,
  allowSubmitWhileStreaming,
}: Pick<
  PromptInputProps,
  "onSubmit" | "disabled" | "allowSubmitWhileStreaming"
> & { isGenerating: boolean }) {
  const [draft, setDraft] = useState({ value: "" });
  const { value } = draft;
  const setValue = useCallback((value: string) => setDraft({ value }), []);
  const [failure, setFailure] = useState<{
    draft: typeof draft;
    message: string;
  }>();
  const submitError = failure?.draft === draft ? failure.message : undefined;
  const [submitting, setSubmitting] = useState(false);
  const [files, setFiles] = useState<FileUIPart[]>([]);
  const canSubmit =
    !disabled &&
    !submitting &&
    (!isGenerating || !!allowSubmitWhileStreaming) &&
    (value.trim().length > 0 || files.length > 0);

  const submit = async () => {
    const text = value.trim();
    if (!canSubmit) return;
    setFailure(undefined);
    try {
      const result = onSubmit(text, files);
      if (result instanceof Promise) {
        setSubmitting(true);
        if ((await result) === false) return;
      }
      setDraft((current) => (current === draft ? { value: "" } : current));
      const submitted = new Set(files);
      setFiles((current) => current.filter((file) => !submitted.has(file)));
    } catch (cause) {
      setFailure({
        draft,
        message: cause instanceof Error ? cause.message : String(cause),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return { value, setValue, files, setFiles, canSubmit, submit, submitError };
}

function PromptActions({
  isGenerating,
  allowSubmitWhileStreaming,
  onStop,
  stopLabel,
  submitVariant,
  canSubmit,
}: Pick<
  PromptInputProps,
  "onStop" | "stopLabel" | "allowSubmitWhileStreaming"
> & {
  isGenerating: boolean;
  submitVariant: PromptSubmitVariant;
  canSubmit: boolean;
}) {
  return (
    <>
      {isGenerating && onStop && (
        <Button
          type="button"
          size="icon"
          variant="secondary"
          aria-label={stopLabel}
          onClick={onStop}
        >
          <Icon icon={UiStop} className="size-4" />
        </Button>
      )}
      {(!isGenerating || allowSubmitWhileStreaming) && (
        <Button
          type="submit"
          size="icon"
          variant={submitVariant.variant}
          aria-label="Send"
          title={submitVariant.description}
          data-delivery={submitVariant.kind}
          disabled={!canSubmit}
        >
          <Icon icon={submitVariant.icon} className="size-4" />
        </Button>
      )}
    </>
  );
}
