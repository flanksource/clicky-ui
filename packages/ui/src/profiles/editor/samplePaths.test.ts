import { describe, expect, it } from "vitest";
import { lookupSamplePath, sampleFieldPaths } from "./samplePaths";

const tags = [
  { key: "service.name", value: "checkout" },
  { key: "http.status", vLong: 200 },
];

describe("sampleFieldPaths", () => {
  it("lists nested object keys as dotted paths, leaving arrays and scalars as leaves, with their types", () => {
    const rows = [
      { traceID: "t1", process: { serviceName: "api", tags } },
      { traceID: "t2", duration: 4, process: { serviceName: "web" } },
    ];
    expect(sampleFieldPaths(rows)).toEqual([
      { path: "duration", types: ["number"] },
      { path: "process.serviceName", types: ["string"] },
      { path: "process.tags", types: ["array"] },
      { path: "traceID", types: ["string"] },
    ]);
  });

  it("reports every type a path holds across rows", () => {
    expect(sampleFieldPaths([{ tags: "[]" }, { tags: [] }])).toEqual([{ path: "tags", types: ["array", "string"] }]);
  });
});

// Mirrors query/row_path.go lookupRowPath: a literal key wins over splitting at every level.
describe("lookupSamplePath", () => {
  it.each([
    { name: "a literal key with dots", row: { "a.b.c": 1 }, path: "a.b.c", expected: { found: true, value: 1 } },
    { name: "nested objects", row: { a: { b: { c: 2 } } }, path: "a.b.c", expected: { found: true, value: 2 } },
    { name: "a dotted key at the deepest level", row: { a: { b: { "c.d": 3 } } }, path: "a.b.c.d", expected: { found: true, value: 3 } },
    { name: "a dotted key holding the rest of the path", row: { a: { "b.c": 4 } }, path: "a.b.c", expected: { found: true, value: 4 } },
    { name: "a null value, which is present", row: { a: { b: null } }, path: "a.b", expected: { found: true, value: null } },
    { name: "a literal key over the nested walk", row: { "a.b": "literal", a: { b: "nested" } }, path: "a.b", expected: { found: true, value: "literal" } },
    { name: "a literal key over splitting at a deeper level", row: { a: { b: { c: "split" }, "b.c": "literal" } }, path: "a.b.c", expected: { found: true, value: "literal" } },
    { name: "a path stopping at a list", row: { a: [{ key: "b", value: 1 }] }, path: "a.b", expected: { found: false } },
    { name: "a path the row lacks", row: { x: 1 }, path: "a.b", expected: { found: false } },
    { name: "a prototype key", row: {}, path: "constructor.name", expected: { found: false } },
  ])("resolves $name", ({ row, path, expected }) => {
    expect(lookupSamplePath(row, path)).toEqual(expected);
  });

  it("does not resolve a path against a row that is not an object", () => {
    expect(lookupSamplePath("text", "a")).toEqual({ found: false });
    expect(lookupSamplePath(null, "a")).toEqual({ found: false });
  });
});
