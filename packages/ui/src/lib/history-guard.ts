type HistoryGuard = { url: string; allow: () => boolean };

const guards = new Set<HistoryGuard>();
const decided = new WeakMap<Event, boolean>();
const replaced = new Set<() => void>();

/** Registers a page the browser's Back and Forward must ask before leaving. Returns its removal. */
export function guardHistory(guard: HistoryGuard): () => void {
  guards.add(guard);
  return () => guards.delete(guard);
}

/** Calls back whenever replaceUrl rewrites the current entry. Returns its removal. */
export function onUrlReplaced(listener: () => void): () => void {
  replaced.add(listener);
  return () => replaced.delete(listener);
}

/**
 * Rewrites the current entry's URL and tells the browser routers, which
 * history.replaceState alone does not. It dispatches no popstate: a host's own
 * router would take that for a traversal.
 */
export function replaceUrl(url: string): void {
  window.history.replaceState(window.history.state, "", url);
  followWithinPage();
  replaced.forEach((listener) => listener());
}

/** A guarded page that moved within itself is returned to where it now is. */
function followWithinPage() {
  for (const guard of guards) {
    if (new URL(guard.url).pathname === window.location.pathname) guard.url = window.location.href;
  }
}

/**
 * Whether a router may follow a popstate. A refused one has the guarded URL
 * put back, so the page and the address bar still agree. It is pushed rather
 * than traversed back to, because a traversal completes later and the router
 * would meanwhile read the refused URL and unmount the page; the cost is that
 * refusing Forward drops the entries ahead.
 *
 * Routers ask this from their own listener. A guard cannot get in ahead of them
 * with a listener of its own: Chrome runs an event's listeners on window in the
 * order they were added, capturing or not. Every subscriber sees the same event,
 * so the reader is asked once and the rest get that answer.
 */
export function historyAllowed(event: Event): boolean {
  const known = decided.get(event);
  if (known !== undefined) return known;
  // A router's own navigate dispatches popstate too; only the browser's Back
  // and Forward dispatch a trusted one.
  const refused = event.isTrusted
    ? [...guards].find((guard) => new URL(guard.url).pathname !== window.location.pathname && !guard.allow())
    : undefined;
  if (refused) window.history.pushState(window.history.state, "", refused.url);
  else followWithinPage();
  decided.set(event, !refused);
  return !refused;
}
