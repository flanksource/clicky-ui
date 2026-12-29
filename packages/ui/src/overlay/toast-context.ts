import { createContext, useContext, type ReactNode } from "react";
import type { BadgeTone } from "../data/Badge";
import type { ModalSubmissionResult, SubmissionRequest } from "./submission";

export type ToastTone = BadgeTone;

export type ToastAction = {
  label: string;
  /** Runs once; the toast closes with it. */
  onClick: () => void;
};

export type ToastOptions = {
  /** Message body. */
  message: ReactNode;
  /** Semantic color of the leading dot. `danger` is announced as an alert. Defaults to `neutral`. */
  tone?: ToastTone;
  /**
   * Auto-dismiss delay in ms. `0` keeps it until dismissed. A toast with an
   * action stays longer by default, and a pending one until it is updated.
   */
  durationMs?: number;
  /** One thing to do about the message, e.g. Undo. */
  action?: ToastAction;
  /** Work is under way: shows a spinner and cannot be dismissed. Settle it with `update`. */
  pending?: boolean;
};

export type ToastEntry = ToastOptions & { id: number };

/** What the toast of a request says while it runs and once it succeeded. */
export type SubmissionToast<T> = {
  pending: ReactNode;
  success: (value: T) => ToastOptions | string;
};

export type TrackOptions<T> = SubmissionToast<T> & {
  request: SubmissionRequest<T>;
  /**
   * Takes over a failure, e.g. by reopening a form, so that the toast just goes
   * away. Return `false` to leave it in the toast, which is the default: it
   * stays there until dismissed.
   */
  onFailure?: (result: Exclude<ModalSubmissionResult<T>, { status: "success" }>) => boolean;
};

export type ToastContextValue = {
  /** Show a toast; returns its id. Pass a string for a neutral message. */
  toast: (options: ToastOptions | string) => number;
  /** Replace a toast in place and restart its delay. Does nothing once it is gone. */
  update: (id: number, options: ToastOptions | string) => void;
  /** Dismiss a toast by id. */
  dismiss: (id: number) => void;
  /** Run a request behind one toast: pending first, then what became of it. */
  track: <T>(options: TrackOptions<T>) => Promise<ModalSubmissionResult<T>>;
};

export const ToastContext = createContext<ToastContextValue | null>(null);

/** Access the toast API. Must be called under a `<ToastProvider>`. */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within a <ToastProvider>");
  return ctx;
}
