import { useSyncExternalStore } from "react";

/**
 * Unsent "comment before reopening" text per comment. Held outside the review
 * panel, which is unmounted whenever the review walks to another page.
 */
const drafts = new Map<string, string>();
const listeners = new Set<() => void>();

export function setReviewDraft(commentId: string, body: string): void {
  if (body) drafts.set(commentId, body);
  else drafts.delete(commentId);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useReviewDraft(commentId: string | undefined): string {
  return useSyncExternalStore(subscribe, () => (commentId ? drafts.get(commentId) ?? "" : ""));
}
