import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ConfirmDialog, type ConfirmOptions } from "./ConfirmDialog";

type PendingConfirm = { options: ConfirmOptions; resolve: (confirmed: boolean) => void };

/**
 * Promise-returning confirmation, for call sites that need an answer inline —
 * a guard before a mutation. Render `dialog` once.
 */
export function useConfirm(): {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  dialog: ReactNode;
} {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const pendingRef = useRef<PendingConfirm | null>(null);

  useEffect(() => () => pendingRef.current?.resolve(false), []);

  const confirm = useCallback((options: ConfirmOptions) => {
    // A newer request supersedes one still on screen.
    pendingRef.current?.resolve(false);
    return new Promise<boolean>((resolve) => {
      const next = { options, resolve };
      pendingRef.current = next;
      setPending(next);
    });
  }, []);

  const settle = (confirmed: boolean) => {
    pendingRef.current = null;
    setPending(null);
    pending?.resolve(confirmed);
  };

  const dialog = pending ? (
    <ConfirmDialog {...pending.options} open onConfirm={() => settle(true)} onCancel={() => settle(false)} />
  ) : null;
  return { confirm, dialog };
}
