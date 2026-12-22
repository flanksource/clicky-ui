type HistoryGuard = { url: string; allow: () => boolean };

const guards = new Set<HistoryGuard>();
const decided = new WeakMap<Event, boolean>();

/** Registers a page the browser's Back and Forward must ask before leaving. Returns its removal. */
export function guardHistory(guard: HistoryGuard): () => void {
  guards.add(guard);
  return () => guards.delete(guard);
}

/**
 * Whether a router may follow a popstate. A refused one has the guarded URL
 * put back, so the page and the address bar still agree.
 *
 * Routers ask this from their own listener. A guard cannot get in ahead of them
 * with a listener of its own: Chrome runs an event's listeners on window in the
 * order they were added, capturing or not. Every subscriber sees the same event,
 * so the reader is asked once and the rest get that answer.
 */
export function historyAllowed(event: Event): boolean {
  // A router's own navigate dispatches popstate too; only the browser's Back
  // and Forward dispatch a trusted one.
  if (!event.isTrusted) return true;
  const known = decided.get(event);
  if (known !== undefined) return known;
  const refused = [...guards].find(
    (guard) => new URL(guard.url).pathname !== window.location.pathname && !guard.allow(),
  );
  if (refused) window.history.pushState(window.history.state, "", refused.url);
  decided.set(event, !refused);
  return !refused;
}
