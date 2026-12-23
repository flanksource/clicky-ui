import { useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Runs `run` once `query` has been still for `delay` (at once when it is
 * cleared), and again whenever `rerunKey` changes, aborting the run it
 * replaces. Returns the query the latest run was given.
 */
export function useDebouncedRequest({ query, delay, rerunKey, run }: {
  query: string;
  delay: number;
  rerunKey: string;
  run: (query: string, signal: AbortSignal) => void;
}): string {
  const [settled, setSettled] = useState(query);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(query), query ? delay : 0);
    return () => window.clearTimeout(timer);
  }, [query, delay]);
  const latest = useRef(run);
  useLayoutEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    const controller = new AbortController();
    latest.current(settled, controller.signal);
    return () => controller.abort();
  }, [settled, rerunKey]);
  return settled;
}
