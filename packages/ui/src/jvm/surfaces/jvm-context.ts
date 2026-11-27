import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import type { JvmDiagnosticsClient } from "../protocol/client";
import type { jvmKeys } from "../protocol/query-keys";
import { patchesFromStatus } from "../protocol/status";

export type JvmContextValue = {
  client: JvmDiagnosticsClient;
  /** Opaque identity of the JVM (agent id, deployment, …); namespaces the query cache. */
  scope: string;
  keys: ReturnType<typeof jvmKeys>;
};

export const JvmContext = createContext<JvmContextValue | null>(null);

export function useJvm(): JvmContextValue {
  const value = useContext(JvmContext);
  if (!value) throw new Error("useJvm must be used inside a <JvmProvider>");
  return value;
}

const STATUS_POLL_MS = 10_000;

/** The one definition of the status query, so every observer of `keys.status` fetches and polls identically. */
function useStatusQueryOptions() {
  const { client, keys } = useJvm();
  return { queryKey: keys.status, queryFn: ({ signal }: { signal: AbortSignal }) => client.status({ signal }), refetchInterval: STATUS_POLL_MS };
}

/** The agent's runtime capabilities, refreshed every 10s. */
export function useJvmStatus() {
  return useQuery(useStatusQueryOptions());
}

/**
 * The patch register, read from the same query as `useJvmStatus` (one `jvm.status` call per poll,
 * shared by every surface) and selected out of it; the rows are validated here, so a malformed one
 * fails the register and not the status. Invalidate `keys.status` to refresh it after a patch or
 * restore; an uninstrumented JVM reads as an empty register without being asked again.
 */
export function useJvmPatches() {
  return useQuery({ ...useStatusQueryOptions(), select: patchesFromStatus });
}
