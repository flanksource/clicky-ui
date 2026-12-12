import { describe, expect, it } from "vitest";
import {
  LAZY_GROUP_ALL_SCOPE_ID,
  appendLazyGroupPage,
  lazyGroupHasMore,
  lazyGroupPathKey,
  lazyGroupScopeId,
  parseLazyGroupScopeId,
  type LazyGroupPage,
} from "./DataTable.grouping";

type Row = { id: string };

describe("lazy group scope ids", () => {
  it("names the whole matched set with the reserved id and a group by its path", () => {
    expect(lazyGroupScopeId([])).toBe(LAZY_GROUP_ALL_SCOPE_ID);
    expect(lazyGroupScopeId(["pending", "2025"])).toBe('group:["pending","2025"]');
  });

  it("round-trips paths whose keys contain separators and quotes", () => {
    for (const path of [["pending"], ["a/b", 'c"d', "e,f"], ["\u0000empty"]]) {
      expect(parseLazyGroupScopeId(lazyGroupScopeId(path))).toEqual(path);
    }
    expect(parseLazyGroupScopeId(LAZY_GROUP_ALL_SCOPE_ID)).toEqual([]);
  });

  it("refuses ids it did not produce", () => {
    for (const id of ["", "group:", "group:[]", "group:[1]", 'group:{"a":1}', "pending"]) {
      expect(() => parseLazyGroupScopeId(id), id).toThrow();
    }
  });

  it("keys paths unambiguously", () => {
    expect(lazyGroupPathKey(["a", "b"])).not.toBe(lazyGroupPathKey(["a,b"]));
    expect(lazyGroupPathKey([])).toBe("[]");
  });
});

describe("appendLazyGroupPage", () => {
  const rows = (ids: string[], total: number, nextCursor?: string): LazyGroupPage<Row> => ({
    kind: "rows",
    rows: ids.map((id) => ({ id })),
    total,
    ...(nextCursor ? { nextCursor } : {}),
  });

  it("concatenates rows and takes total and cursor from the newest page", () => {
    const merged = appendLazyGroupPage(rows(["a", "b"], 5, "c1"), rows(["c"], 4, "c2"));
    expect(merged).toEqual(rows(["a", "b", "c"], 4, "c2"));
  });

  it("drops the cursor once the host stops returning one", () => {
    expect(appendLazyGroupPage(rows(["a"], 2, "c1"), rows(["b"], 2))).toEqual(rows(["a", "b"], 2));
  });

  it("concatenates sub-groups", () => {
    const first: LazyGroupPage<Row> = { kind: "groups", groups: [{ key: "x", label: "X", count: 1 }], total: 2 };
    const second: LazyGroupPage<Row> = { kind: "groups", groups: [{ key: "y", label: "Y", count: 3 }], total: 2 };
    expect(appendLazyGroupPage(first, second)).toEqual({
      kind: "groups",
      groups: [{ key: "x", label: "X", count: 1 }, { key: "y", label: "Y", count: 3 }],
      total: 2,
    });
  });

  it("refuses to turn a group of rows into a group of sub-groups", () => {
    expect(() => appendLazyGroupPage(rows(["a"], 2), { kind: "groups", groups: [], total: 2 })).toThrow("already loaded rows");
  });

  it("reports more only while loaded children trail the total", () => {
    expect(lazyGroupHasMore(rows(["a"], 2))).toBe(true);
    expect(lazyGroupHasMore(rows(["a", "b"], 2))).toBe(false);
    expect(lazyGroupHasMore({ kind: "groups", groups: [], total: 0 })).toBe(false);
  });
});
