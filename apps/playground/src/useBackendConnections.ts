import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BackendConnection } from "../plugins/connections-server";
import { requestJson } from "./api";
import { queryClient, useQueryError } from "./query-client";
import { CONNECTIONS_ROUTE } from "./routes";

function validConnections(result: { connections: BackendConnection[] }): BackendConnection[] {
  const valid = Array.isArray(result.connections) && result.connections.length === 2 && ["Gavel", "Captain"].every(name => result.connections.some(connection =>
    connection.name === name && typeof connection.url === "string" &&
    ["connected", "incompatible", "disconnected"].includes(connection.status) && (connection.status === "connected" || typeof connection.error === "string")));
  if (!valid) throw new Error("Invalid backend connection status response");
  return result.connections;
}

const connectionsQuery = {
  queryKey: ["connections"] as const,
  queryFn: async ({ signal }: { signal: AbortSignal }) =>
    validConnections(await requestJson<{ connections: BackendConnection[] }>(CONNECTIONS_ROUTE, { signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]) })),
  refetchInterval: 10_000,
};

export function useBackendConnections() {
  const query = useQuery(connectionsQuery, queryClient);
  const error = useQueryError(query, "connections");
  const retry = useCallback(() => void queryClient.invalidateQueries({ queryKey: connectionsQuery.queryKey }), []);
  return { connections: query.data ?? null, error, refreshing: query.isFetching, retry };
}
