import { useId, useState, type ReactNode } from "react";
import { Button } from "../components/button";
import { InputField } from "../components/InputField";
import { Callout } from "../data/Callout";
import { Modal } from "./Modal";

/** A free-text field the confirmation collects, e.g. why a request is being rejected. */
export type ConfirmReasonOptions = {
  /** Accessible label and visible caption. Defaults to "Reason". */
  label?: string;
  /** Confirm stays disabled while the trimmed text is empty. */
  required?: boolean;
  placeholder?: string;
};

export type ConfirmOptions = {
  /** Heading, and the dialog's accessible label when it is a string. */
  title: ReactNode;
  /** What proceeding does. */
  message?: ReactNode;
  /** The risk, drawn as a warning banner above the message. */
  warning?: ReactNode;
  /** Defaults to "Confirm". */
  confirmLabel?: string;
  /** Defaults to "Cancel". */
  cancelLabel?: string;
  variant?: "default" | "destructive";
  /** Collects a reason with the confirmation; `onConfirm` receives its trimmed text. */
  reason?: ConfirmReasonOptions;
};

export type ConfirmDialogProps = ConfirmOptions & {
  open: boolean;
  /** Receives the trimmed reason text when `reason` is set, otherwise `undefined`. */
  onConfirm: (reason?: string) => void;
  onCancel: () => void;
  /**
   * The confirmed action is in flight: the confirm button is disabled and marked busy so it cannot
   * fire twice. Cancel, Escape and the close button still call `onCancel`, as in the library's other
   * submit dialogs (`Modal` has no pending state of its own); the host decides whether that aborts.
   */
  pending?: boolean;
  /**
   * Why the action failed, e.g. a server refusal. Shown as `Modal`'s alert above the footer and
   * announced when it appears. Not for the risk the action carries: that is `warning`.
   */
  error?: ReactNode;
};

/**
 * "Are you sure", with an optional warning banner.
 *
 * Escape and the close button cancel. `pending` and `error` carry an async action's progress and
 * refusal in the same dialog. Pair with `useConfirm` for a promise-returning prompt.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  warning,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  reason,
  onConfirm,
  onCancel,
  pending = false,
  error,
}: ConfirmDialogProps) {
  const [reasonText, setReasonText] = useState("");
  const [wasOpen, setWasOpen] = useState(open);
  const reasonId = useId();
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setReasonText("");
  }
  const reasonMissing = Boolean(reason?.required) && reasonText.trim() === "";

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      expandable={false}
      error={error}
      footer={
        <div className="flex justify-end gap-density-2">
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={variant}
            size="sm"
            loading={pending}
            disabled={reasonMissing}
            onClick={() => onConfirm(reason ? reasonText.trim() : undefined)}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="space-y-density-3">
        {warning ? (
          <Callout variant="warning" className="my-0">
            {warning}
          </Callout>
        ) : null}
        {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
        {reason ? (
          <div className="space-y-density-1">
            <label htmlFor={reasonId} className="text-xs font-medium text-foreground">
              {reason.label ?? "Reason"}
            </label>
            <InputField
              as="textarea"
              id={reasonId}
              rows={3}
              value={reasonText}
              onChange={setReasonText}
              required={Boolean(reason.required)}
              {...(reason.placeholder ? { placeholder: reason.placeholder } : {})}
            />
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
