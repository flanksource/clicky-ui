import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/utils";
import { LoadingDots } from "../components/loading";
import { Icon } from "../data/Icon";
import { UiClose } from "../icons";
import { useModalOpen } from "./modalStack";
import { settleSubmission, submissionError, type ModalSubmissionResult } from "./submission";
import { loopTab } from "./tabLoop";
import {
  ToastContext,
  type ToastContextValue,
  type ToastEntry,
  type ToastOptions,
  type ToastTone,
  type TrackOptions,
} from "./toast-context";
import { zIndex } from "./zIndex";

const DEFAULT_DURATION_MS = 2200;
// Long enough to read the message, decide and reach the button.
const ACTION_DURATION_MS = 8000;

const DOT_TONE: Record<ToastTone, string> = {
  success: "bg-emerald-500",
  danger: "bg-rose-500",
  warning: "bg-amber-500",
  info: "bg-sky-500",
  neutral: "bg-primary",
};

export type ToastProviderProps = {
  children: ReactNode;
  /** Default auto-dismiss delay applied when a toast omits `durationMs`. */
  durationMs?: number;
};

const normalize = (options: ToastOptions | string): ToastOptions =>
  typeof options === "string" ? { message: options } : options;

/** The write is done, so a broken description must not make it look unfinished. */
function describeSuccess<T>(success: TrackOptions<T>["success"], value: T): ToastOptions {
  try {
    return normalize(success(value));
  } catch (error) {
    console.error("The success toast could not be described", error);
    return { message: "Done", tone: "success" };
  }
}

/**
 * Provides the imperative toast API and renders the bottom-center stack into a
 * portal (the Gavel `PRDetail` confirmation toast — a tone dot plus a transient
 * message). Built on clicky tokens; auto-dismisses after `durationMs`. Consume
 * the API with `useToast()` from `./toast-context`.
 */
export function ToastProvider({ children, durationMs = DEFAULT_DURATION_MS }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const idRef = useRef(0);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const modalOpen = useModalOpen();
  const stack = useRef<HTMLDivElement>(null);
  // The control that had the focus before a toast did.
  const cameFrom = useRef<HTMLElement | null>(null);

  const stopTimer = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  }, []);

  const dismiss = useCallback(
    (id: number) => {
      const leaving = stack.current?.querySelector(`[data-toast='${id}']`);
      if (leaving?.contains(document.activeElement)) cameFrom.current?.focus({ preventScroll: true });
      setToasts((cur) => cur.filter((t) => t.id !== id));
      stopTimer(id);
    },
    [stopTimer],
  );

  const startTimer = useCallback(
    (id: number, options: ToastOptions) => {
      stopTimer(id);
      const fallback = options.pending ? 0 : options.action ? Math.max(ACTION_DURATION_MS, durationMs) : durationMs;
      const ttl = options.durationMs ?? fallback;
      if (ttl > 0) timers.current.set(id, setTimeout(() => dismiss(id), ttl));
    },
    [dismiss, durationMs, stopTimer],
  );

  const toast = useCallback(
    (options: ToastOptions | string) => {
      const normalized = normalize(options);
      const id = (idRef.current += 1);
      setToasts((cur) => [...cur, { tone: "neutral", ...normalized, id }]);
      startTimer(id, normalized);
      return id;
    },
    [startTimer],
  );

  const update = useCallback(
    (id: number, options: ToastOptions | string) => {
      const normalized = normalize(options);
      setToasts((cur) => cur.map((t) => (t.id === id ? { tone: "neutral", ...normalized, id } : t)));
      startTimer(id, normalized);
    },
    [startTimer],
  );

  const track = useCallback(
    async <T,>({ pending, request, success, onFailure }: TrackOptions<T>): Promise<ModalSubmissionResult<T>> => {
      const id = toast({ message: pending, pending: true });
      let settled = false;
      const result = await settleSubmission(request, (message) => {
        if (!settled) update(id, { message, pending: true });
      });
      settled = true;
      if (result.status === "success") {
        update(id, describeSuccess(success, result.value));
        return result;
      }
      let handled = false;
      try {
        handled = onFailure?.(result) ?? false;
      } finally {
        if (handled) dismiss(id);
        else update(id, { message: submissionError(result), tone: "danger", durationMs: 0 });
      }
      return result;
    },
    [dismiss, toast, update],
  );

  // A dialog keeps Tab to itself, so an action like Undo could not be reached
  // before the toast is gone. Captured, to come before the dialog.
  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const focused = document.activeElement;
      if (event.key !== "Tab" || !stack.current || !focused) return;
      const origin = stack.current.contains(focused) ? cameFrom.current : focused;
      const dialog = origin?.closest<HTMLElement>("[role='alertdialog'], [role='dialog']");
      if (!dialog?.isConnected || !loopTab(dialog, stack.current, event.shiftKey)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [modalOpen]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((handle) => clearTimeout(handle));
      pending.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({ toast, update, dismiss, track }),
    [toast, update, dismiss, track],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document !== "undefined" &&
        createPortal(
          <div
            ref={stack}
            data-slot="toast-stack"
            onFocus={({ relatedTarget, currentTarget }) => {
              if (relatedTarget instanceof HTMLElement && !currentTarget.contains(relatedTarget)) cameFrom.current = relatedTarget;
            }}
            className={cn(
              "pointer-events-none fixed inset-x-0 bottom-6 flex flex-col items-center gap-density-2 px-density-4",
              // A phone's dialog fills the screen and keeps its buttons at the bottom.
              modalOpen && "max-sm:top-16 max-sm:bottom-auto",
            )}
            style={{ zIndex: zIndex.toast }}
          >
            {toasts.map((entry) => (
              <ToastView key={entry.id} entry={entry} onDismiss={() => dismiss(entry.id)} />
            ))}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

function ToastView({ entry, onDismiss }: { entry: ToastEntry; onDismiss: () => void }) {
  const { message, tone = "neutral", action, pending } = entry;
  const role = tone === "danger" ? "alert" : "status";
  return (
    <div
      // A role that changes on the same element is not announced.
      key={role}
      role={role}
      data-toast={entry.id}
      className={cn(
        "pointer-events-auto flex max-w-full items-center gap-density-2 rounded-md border border-border sm:max-w-lg",
        "bg-popover px-density-3 py-density-2 text-sm font-medium text-popover-foreground shadow-lg",
      )}
    >
      {pending ? (
        <LoadingDots className="size-4 shrink-0" />
      ) : (
        <span className={cn("h-2 w-2 shrink-0 rounded-full", DOT_TONE[tone])} />
      )}
      <span className="min-w-0 wrap-break-word">{message}</span>
      {action && (
        <button
          type="button"
          onClick={() => {
            onDismiss();
            action.onClick();
          }}
          className="ml-1 shrink-0 text-primary underline-offset-2 hover:underline"
        >
          {action.label}
        </button>
      )}
      {!pending && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="ml-1 shrink-0 text-muted-foreground transition-colors hover:text-foreground"
        >
          <Icon icon={UiClose} className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
