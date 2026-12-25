import { useQuery } from "@tanstack/react-query";
import { errorMessage } from "../api";
import { queryClient, useQueryError } from "../query-client";
import { fetchCaptainSessions } from "./agent-runs-api";
import { readPageTargets } from "./page-targets";
import { pageInSessionScope } from "./session-scope";

const CAPTAIN_POLL_MS = 10_000;

/** One list per page scope, shared by every menu, picker and bar that shows it. */
export const captainSessionsQuery = (page?: string) => ({
  queryKey: ["captain-sessions", page ?? ""] as const,
  queryFn: () => {
    const linked = page ? Object.entries(readPageTargets()).flatMap(([key, target]) => pageInSessionScope(key, page) && target.kind !== "playground" ? [target.sessionId] : []) : [];
    return fetchCaptainSessions(page, linked);
  },
  refetchInterval: CAPTAIN_POLL_MS,
});

export function useCaptainSessions(page?: string) {
  const query = useQuery(captainSessionsQuery(page), queryClient);
  const failure = useQueryError(query, page ?? "");
  return { sessions: query.data ?? null, error: failure ? errorMessage(failure) : null };
}
