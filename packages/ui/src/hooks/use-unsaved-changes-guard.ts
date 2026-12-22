import { useCallback, useEffect } from "react";
import { guardHistory } from "../lib/history-guard";
import { useLatest } from "./use-latest";

export const DEFAULT_UNSAVED_CHANGES_MESSAGE =
  "You have unsaved changes. Leave this page and discard them?";

export type UseUnsavedChangesGuardOptions = {
  /** Shown by `confirmNavigation`. Browsers ignore custom text on `beforeunload` and show their own. */
  message?: string;
  /** Asks the user. Defaults to `window.confirm`; supply a dialog-backed one to match the host UI. */
  confirm?: (message: string) => boolean;
};

export type UnsavedChangesGuard = {
  /**
   * Returns true when it is fine to leave: nothing is dirty, or the user
   * agreed. Call it before an in-app navigation (a cancel button, a row click,
   * a router `navigate`) and skip the navigation when it returns false.
   */
  confirmNavigation: () => boolean;
};

/**
 * Guards unsaved edits. While `dirty`, closing or reloading the tab triggers
 * the browser's own leave-page prompt (`beforeunload`), and the browser's Back
 * and Forward ask before clicky-ui's browser router follows them.
 *
 * Other in-app navigation cannot be blocked from here: the RouterAdapter has
 * no blocking seam, so a host `navigate` or `<Link>` click is not intercepted.
 * Route those through `confirmNavigation()`.
 */
export function useUnsavedChangesGuard(
  dirty: boolean,
  { message = DEFAULT_UNSAVED_CHANGES_MESSAGE, confirm = (text) => window.confirm(text) }: UseUnsavedChangesGuardOptions = {},
): UnsavedChangesGuard {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Chromium only shows the prompt when returnValue is set.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const latest = useLatest({ dirty, message, confirm });
  useEffect(() => {
    if (!dirty) return;
    return guardHistory({
      url: window.location.href,
      allow: () => latest.current.confirm(latest.current.message),
    });
  }, [dirty, latest]);

  const confirmNavigation = useCallback(() => {
    const { dirty: isDirty, message: text, confirm: ask } = latest.current;
    return !isDirty || ask(text);
  }, [latest]);

  return { confirmNavigation };
}
