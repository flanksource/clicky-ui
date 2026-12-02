import type { ReactNode } from "react";
import { Button } from "../components/button";
import { Callout } from "../data/Callout";
import { Modal } from "./Modal";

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
};

export type ConfirmDialogProps = ConfirmOptions & {
  open: boolean;
  onConfirm: () => void;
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
  onConfirm,
  onCancel,
  pending = false,
  error,
}: ConfirmDialogProps) {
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
          <Button type="button" variant={variant} size="sm" loading={pending} onClick={onConfirm}>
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
      </div>
    </Modal>
  );
}
