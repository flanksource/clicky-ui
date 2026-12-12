import { describe, expect, it } from "vitest";
import type { AppShellNavItem } from "./AppShell";
import { isNavItemActive, resolveNavOrder } from "./AppShell.nav.match";

type MatchFields = Partial<Pick<AppShellNavItem, "active" | "match" | "external">>;
const item = (to: string, extra: MatchFields = {}) => ({ to, ...extra });

describe("isNavItemActive", () => {
  it("is inactive without `active` or `match`, so existing hosts keep their own highlighting", () => {
    expect(isNavItemActive(item("/rates"), "/rates")).toBe(false);
  });

  it("lets an explicit `active` win over `match` in both directions", () => {
    expect(isNavItemActive(item("/rates", { active: true, match: "exact" }), "/other")).toBe(true);
    expect(isNavItemActive(item("/rates", { active: false, match: "exact" }), "/rates")).toBe(false);
  });

  it.each([
    ["exact", "/rates", "/rates", true],
    ["exact", "/rates", "/rates/", true],
    ["exact", "/rates", "/rates/preview", false],
    ["exact", "/rates?tab=a#x", "/rates", true],
    ["prefix", "/rates", "/rates", true],
    ["prefix", "/rates", "/rates/preview", true],
    ["prefix", "/rates", "/rates-archive", false],
    ["prefix", "/", "/", true],
    ["prefix", "/", "/rates", false],
  ] as const)("%s match of %s against %s is %s", (match, to, pathname, expected) => {
    expect(isNavItemActive(item(to, { match }), pathname)).toBe(expected);
  });

  it("matches route patterns: :param is one segment and a trailing * is the rest", () => {
    const patterns = ["/template-editor/:name", "/files/*"];
    const active = (pathname: string) => isNavItemActive(item("/templates", { match: patterns }), pathname);
    expect({
      param: active("/template-editor/invoice"),
      paramMissing: active("/template-editor"),
      paramTooDeep: active("/template-editor/invoice/v2"),
      splatDeep: active("/files/a/b/c"),
      splatRoot: active("/files"),
      other: active("/rates/preview"),
    }).toEqual({
      param: true,
      paramMissing: false,
      paramTooDeep: false,
      splatDeep: true,
      splatRoot: true,
      other: false,
    });
  });

  it("lets only the intended item claim /rates/preview", () => {
    const rates = item("/rates", { match: "exact" });
    const preview = item("/rates/preview", { match: "exact" });
    expect([rates, preview].map((entry) => isNavItemActive(entry, "/rates/preview"))).toEqual([false, true]);
  });

  it("never marks an external link active", () => {
    expect(isNavItemActive(item("/docs", { match: "exact", external: true }), "/docs")).toBe(false);
  });

  it("throws for an empty pattern list rather than silently never matching", () => {
    expect(() => isNavItemActive(item("/x", { match: [] }), "/x")).toThrow(/match.*at least one/);
  });
});

describe("resolveNavOrder", () => {
  const defaults = [{ key: "a" }, { key: "b" }, { key: "c" }];

  it("keeps the default order without an order", () => {
    expect(resolveNavOrder(defaults)).toEqual(defaults);
  });

  it("puts listed keys first in the given order and appends the rest in default order", () => {
    expect(resolveNavOrder(defaults, ["c", "a"]).map((n) => n.key)).toEqual(["c", "a", "b"]);
  });

  it("throws on a key that matches no child and on a repeated key", () => {
    expect(() => resolveNavOrder(defaults, ["z"])).toThrow(/"z" matches no item or group/);
    expect(() => resolveNavOrder(defaults, ["a", "a"])).toThrow(/"a" matches no item or group, or is repeated/);
  });
});
