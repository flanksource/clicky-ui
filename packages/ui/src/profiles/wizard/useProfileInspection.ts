import { useQuery } from "@tanstack/react-query";
import {
  browserBaseUrl,
  fetchJSON,
  type BrowserDescriptor,
} from "../connections/connectionBrowserModel";
import { useInspection } from "../connections/useInspection";

/**
 * The connection browser descriptor and the inspection of the index (or
 * database) a profile reads, for the profile's saved connection. Everything that
 * needs the connection's catalog — the query workspace and the source field
 * pickers — reads it through here, so both share one cache entry and one fetch.
 * Without a connection nothing is fetched.
 */
export function useProfileInspection({
  connectionID,
  providerOptions,
  liveOptions = providerOptions,
  selectedDatabase = "",
}: {
  connectionID: string | null;
  /** The options the draft stores. */
  providerOptions: Record<string, unknown>;
  /** The options being edited right now, where they run ahead of the draft. */
  liveOptions?: Record<string, unknown>;
  selectedDatabase?: string;
}) {
  const baseUrl = browserBaseUrl(connectionID ?? "");
  const descriptor = useQuery({
    queryKey: ["profile-wizard-descriptor", connectionID],
    queryFn: () => fetchJSON<BrowserDescriptor>(baseUrl),
    enabled: connectionID !== null,
    retry: 0,
  });
  const explicitTargetKind =
    liveOptions.targetKind ?? providerOptions.targetKind;
  const targetOption =
    descriptor.data?.target?.kind === "index"
      ? descriptor.data.target.option
      : "";
  const inspection = useInspection({
    cacheKey: "profile-wizard-inspection",
    id: connectionID ?? "",
    baseUrl,
    enabled: descriptor.data?.catalog === true,
    database: selectedDatabase,
    fallbackDatabase: String(providerOptions.database ?? ""),
    target: targetOption
      ? String(liveOptions[targetOption] ?? providerOptions[targetOption] ?? "")
      : "",
    ...(typeof explicitTargetKind === "string"
      ? { targetKind: explicitTargetKind }
      : {}),
  });
  return { baseUrl, descriptor, inspection };
}
