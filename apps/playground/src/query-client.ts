/**
 * The playground's one query client: one query per resource, shared by every
 * consumer, so the same endpoint is never fetched or polled twice.
 */
import { useRef } from "react";
import { focusManager, QueryClient } from "@tanstack/react-query";

// react-query watches tab visibility only; a window regaining focus is also when
// another window may have changed what the playground shows.
focusManager.setEventListener((onFocus) => {
  if (typeof window === "undefined") return undefined;
  const listener = () => { if (document.visibilityState !== "hidden") onFocus(); };
  window.addEventListener("focus", listener);
  window.addEventListener("visibilitychange", listener);
  return () => {
    window.removeEventListener("focus", listener);
    window.removeEventListener("visibilitychange", listener);
  };
});

export const queryClient = new QueryClient({
  // The server is this machine: a failure is shown at once instead of being retried behind a spinner.
  defaultOptions: { queries: { retry: false, networkMode: "always" } },
});
queryClient.mount();

/**
 * The error of a query until it next succeeds. react-query clears the error of a
 * query with no data while it retries, which would blink the message away on
 * every poll.
 */
export function useQueryError(query: { error: Error | null; isSuccess: boolean }, key: string): Error | null {
  const last = useRef<{ key: string; error: Error } | null>(null);
  if (query.error) last.current = { key, error: query.error };
  else if (query.isSuccess || last.current?.key !== key) last.current = null;
  return last.current?.error ?? null;
}
