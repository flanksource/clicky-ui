import { requestJson } from "../api";
import { NAVIGATION_ROUTE } from "../routes";
import { navigationSearch, type NavigationQuery, type NavigationResponse } from "./types";

export function fetchNavigation(query: NavigationQuery, signal?: AbortSignal): Promise<NavigationResponse> {
  return requestJson<NavigationResponse>(`${NAVIGATION_ROUTE}?${navigationSearch(query)}`, signal ? { signal } : undefined, {
    subject: "Navigation request",
    nonJson: (status) => `Navigation request failed (${status}): the playground server did not answer with JSON`,
    invalid: (value) => (Array.isArray((value as { children?: unknown } | null)?.children) ? undefined : "Navigation response has no children array"),
  });
}
