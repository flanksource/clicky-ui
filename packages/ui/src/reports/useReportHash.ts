import { useCallback, useMemo, useSyncExternalStore } from "react";

export type ReportHashValue = Record<string, string | undefined> | URLSearchParams | string;

export type ReportHashNavigateOptions = {
  /** Rewrites the current history entry instead of adding one. */
  replace?: boolean;
};

export type ReportHash = {
  /** Raw `location.hash`, including the leading `#` (empty when absent). */
  hash: string;
  /** The hash parsed as a query string. */
  params: URLSearchParams;
  get: (key: string) => string | null;
  has: (key: string) => boolean;
  navigate: (next: ReportHashValue, options?: ReportHashNavigateOptions) => void;
};

export function parseReportHash(hash: string): URLSearchParams {
  return new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
}

/** Serializes to the hash body (no leading `#`); undefined record values are dropped. */
export function formatReportHash(value: ReportHashValue): string {
  if (typeof value === "string") return value.startsWith("#") ? value.slice(1) : value;
  if (value instanceof URLSearchParams) return value.toString();
  const params = new URLSearchParams();
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) params.set(key, entry);
  }
  return params.toString();
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const snapshot = () => window.location.hash;
const serverSnapshot = () => "";

/**
 * Hash-based navigation for single-file reports: the hash is a query string (`#view=tests&case=x`).
 * Re-renders on `hashchange`; `navigate` sets the hash (or replaces the entry with `replace`) and
 * re-renders in both cases.
 */
export function useReportHash(): ReportHash {
  const hash = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const params = useMemo(() => parseReportHash(hash), [hash]);
  const navigate = useCallback((next: ReportHashValue, options?: ReportHashNavigateOptions) => {
    const body = formatReportHash(next);
    if (options?.replace) {
      const url = new URL(window.location.href);
      url.hash = body;
      window.history.replaceState(window.history.state, "", url);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      return;
    }
    window.location.hash = body;
  }, []);
  return useMemo(
    () => ({
      hash,
      params,
      get: (key: string) => params.get(key),
      has: (key: string) => params.has(key),
      navigate,
    }),
    [hash, params, navigate],
  );
}
