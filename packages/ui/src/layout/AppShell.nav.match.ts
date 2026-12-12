import { createContext, useContext } from "react";
import type { AppShellNavItem } from "./AppShell";

// The path the nav is rendered against, provided once by NavSections so every
// row (and the tree's active-path search) resolves `match` from the same value
// without each row subscribing to the router.
export const NavPathnameContext = createContext<string | null>(null);

export function useNavPathname(): string {
  const pathname = useContext(NavPathnameContext);
  if (pathname === null) throw new Error("AppShell nav rows must render inside NavSections");
  return pathname;
}

function stripLocation(path: string): string {
  return path.split(/[?#]/, 1)[0] ?? "";
}

function segments(path: string): string[] {
  return stripLocation(path).split("/").filter(Boolean);
}

function matchesPattern(pattern: string, pathname: string): boolean {
  const want = segments(pattern);
  const have = segments(pathname);
  for (const [index, segment] of want.entries()) {
    if (segment === "*" && index === want.length - 1) return true;
    const actual = have[index];
    if (actual === undefined) return false;
    if (!segment.startsWith(":") && segment !== actual) return false;
  }
  return have.length === want.length;
}

/**
 * Whether a nav destination is the current location. An explicit `active`
 * always wins; otherwise `match` decides against `pathname`. With neither, the
 * item is inactive — the host owns highlighting, as before `match` existed.
 */
export function isNavItemActive(
  item: Pick<AppShellNavItem, "to" | "active" | "match" | "external">,
  pathname: string,
): boolean {
  if (item.active !== undefined) return item.active;
  if (item.match === undefined || item.external) return false;
  if (Array.isArray(item.match)) {
    if (item.match.length === 0) {
      throw new Error(`AppShell nav item "${item.to}": match needs at least one route pattern`);
    }
    return item.match.some((pattern) => matchesPattern(pattern, pathname));
  }
  const base = segments(item.to);
  const have = segments(pathname);
  if (item.match === "exact" || base.length === 0) {
    return base.length === have.length && base.every((segment, index) => segment === have[index]);
  }
  return base.length <= have.length && base.every((segment, index) => segment === have[index]);
}

/**
 * Applies a nav `order` (keys of the siblings) to their default order: listed
 * keys come first as given, unlisted ones follow in default order. A key that
 * matches no sibling, or repeats, throws.
 */
export function resolveNavOrder<T extends { key: string }>(defaults: T[], order?: string[]): T[] {
  if (!order) return defaults;
  const byKey = new Map(defaults.map((node) => [node.key, node]));
  const ordered = order.map((key) => {
    const node = byKey.get(key);
    if (!node) {
      throw new Error(
        `Navigation order key "${key}" matches no item or group, or is repeated; expected each of: ${defaults.map((n) => n.key).join(", ")}`,
      );
    }
    byKey.delete(key);
    return node;
  });
  return [...ordered, ...defaults.filter((node) => byKey.has(node.key))];
}
