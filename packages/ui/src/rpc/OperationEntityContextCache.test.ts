import { describe, expect, it } from "vitest";
import { cacheContextItem, cacheContextQuery, type EntityContextCacheResource } from "./OperationEntityContextCache";
import type { ClickySurface } from "./types";

type TodoRow = { shortId: string; title: string; status: string };

const todos: EntityContextCacheResource<TodoRow> = {
  base: "/api/cache-data",
  resource: "todos",
  searchFields: ["title", "ref"],
  numberFields: ["number"],
  params: { hidden: "is.false" },
  order: "updatedAt.desc",
  id: (row) => row.shortId,
  item: (row) => ({ label: row.title, fields: { status: row.status } }),
};

const surface: ClickySurface = { key: "todo", title: "Todo", entity: "todo" } as ClickySurface;

describe("cacheContextQuery", () => {
  it("keeps the resource's filters, order and limit and adds no search without a query", () => {
    expect(cacheContextQuery(todos, "  ", 8)).toEqual({ hidden: "is.false", order: "updatedAt.desc", limit: "8" });
  });

  it("matches the query anywhere in every search field, case-insensitively", () => {
    expect(cacheContextQuery(todos, "clicky-ui#15", 50).or).toBe('(title.ilike."*clicky-ui#15*",ref.ilike."*clicky-ui#15*")');
  });

  it("matches a whole-number query exactly against the number fields too", () => {
    expect(cacheContextQuery(todos, "313", 50).or).toBe('(title.ilike."*313*",ref.ilike."*313*",number.eq.313)');
  });

  it.each([
    ["LIKE wildcards", "50%_done*", String.raw`(title.ilike."*50\\%\\_done\\**",ref.ilike."*50\\%\\_done\\**")`],
    ["quotes, commas and parentheses", 'say "hi", (now)', String.raw`(title.ilike."*say \"hi\", (now)*",ref.ilike."*say \"hi\", (now)*")`],
  ])("quotes and escapes %s as literal text", (_name, query, or) => {
    expect(cacheContextQuery(todos, query, 50).or).toBe(or);
  });

  it("ands the search with an or the resource already filters by", () => {
    const own = "(status.eq.open,status.eq.blocked)";
    expect(cacheContextQuery({ ...todos, params: { or: own } }, "x", 5).or).toEqual([own, '(title.ilike."*x*",ref.ilike."*x*")']);
  });
});

describe("cacheContextItem", () => {
  const row = { shortId: "0b6f9c1e", title: "Fix palette", status: "open" };

  it("is shaped like a hydrated entity row, with the cached row as its record", () => {
    expect(cacheContextItem(surface, todos, row)).toEqual({
      id: "entity:todo:0b6f9c1e",
      type: "todo",
      label: "Fix palette",
      fields: { status: "open" },
      payload: { surfaceKey: "todo", surfaceTitle: "Todo", entity: "todo", id: "0b6f9c1e", record: row },
    });
  });

  it("refuses a row without an id", () => {
    expect(() => cacheContextItem(surface, todos, { ...row, shortId: "" })).toThrow("A todos row has no todo id");
  });
});
