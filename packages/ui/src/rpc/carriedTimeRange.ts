import { filterOperationsBySurface, getOperationClickyMeta } from "./clickyMetadata";
import type { ResolvedOperation } from "./types";

const ROLES = ["time-from", "time-to"] as const;

function rangeParams(operations: ResolvedOperation[], surfaceKey: string) {
  const list = filterOperationsBySurface(operations, surfaceKey).find(
    (operation) => getOperationClickyMeta(operation)?.verb === "list",
  );
  const named = (role: (typeof ROLES)[number]) =>
    list?.operation.parameters?.find((param) => param["x-clicky"]?.role === role)?.name;
  return ROLES.map(named);
}

/**
 * The query string that opens another surface over the window the reader chose
 * on this one. Each names its own parameters, so they are matched by role. Empty
 * unless a window was chosen here and the other surface takes one.
 */
export function carriedTimeRange(
  operations: ResolvedOperation[],
  { from, to, search }: { from: string | undefined; to: string; search: string },
): string {
  if (!from || !search) return "";
  const current = new URLSearchParams(search);
  const sources = rangeParams(operations, from);
  const targets = rangeParams(operations, to);
  const next = new URLSearchParams();
  sources.forEach((source, index) => {
    const target = targets[index];
    const value = source && current.get(source);
    if (target && value) next.set(target, value);
  });
  const text = next.toString();
  return text ? `?${text}` : "";
}
