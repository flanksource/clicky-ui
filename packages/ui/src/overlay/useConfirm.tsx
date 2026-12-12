import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ConfirmDialog, type ConfirmOptions, type ConfirmReasonOptions } from "./ConfirmDialog";

/** The confirmed reason text ("" when the dialog has no reason field), or null when cancelled. */
type ConfirmAnswer = string | null;
type PendingConfirm = { options: ConfirmOptions; resolve: (answer: ConfirmAnswer) => void };

/**
 * Promise-returning confirmation, for call sites that need an answer inline —
 * a guard before a mutation. Render `dialog` once.
 *
 * `confirm` resolves a boolean. `confirmWithReason` adds a reason field and
 * resolves `{ reason }` when confirmed, or `null` when cancelled.
 */
export function useConfirm(): {
  confirm: (options: ConfirmOptions & { reason?: undefined }) => Promise<boolean>;
  confirmWithReason: (
    options: ConfirmOptions & { reason: ConfirmReasonOptions },
  ) => Promise<{ reason: string } | null>;
  dialog: ReactNode;
} {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const pendingRef = useRef<PendingConfirm | null>(null);

  useEffect(() => () => pendingRef.current?.resolve(null), []);

  const ask = useCallback((options: ConfirmOptions) => {
    // A newer request supersedes one still on screen.
    pendingRef.current?.resolve(null);
    return new Promise<ConfirmAnswer>((resolve) => {
      const next = { options, resolve };
      pendingRef.current = next;
      setPending(next);
    });
  }, []);

  const confirm = useCallback(
    async (options: ConfirmOptions & { reason?: undefined }) => (await ask(options)) !== null,
    [ask],
  );

  const confirmWithReason = useCallback(
    async (options: ConfirmOptions & { reason: ConfirmReasonOptions }) => {
      const answer = await ask(options);
      return answer === null ? null : { reason: answer };
    },
    [ask],
  );

  const settle = (answer: ConfirmAnswer) => {
    pendingRef.current = null;
    setPending(null);
    pending?.resolve(answer);
  };

  const dialog = pending ? (
    <ConfirmDialog
      {...pending.options}
      open
      onConfirm={(reason) => settle(reason ?? "")}
      onCancel={() => settle(null)}
    />
  ) : null;
  return { confirm, confirmWithReason, dialog };
}
