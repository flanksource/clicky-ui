import { describe, expect, it } from "vitest";
import { createLazyJSONPathTree, type JSONPathNode } from "../components/jsonPathTree";
import { goTemplatePathFor } from "./goTemplatePath";

/** A node as the tree hands one over, with only the parts goTemplatePathFor reads. */
function node(part: Partial<JSONPathNode> & Pick<JSONPathNode, "path">): JSONPathNode {
  return { key: part.path, value: undefined, kind: "scalar", summary: "", childCount: 0, ...part };
}

describe("goTemplatePathFor", () => {
  it.each([
    ["the document itself", node({ path: "$" }), "{{ . }}"],
    ["a plain key", node({ path: "$.duration" }), "{{ .duration }}"],
    ["nested keys", node({ path: "$.a.b.c" }), "{{ .a.b.c }}"],
    ["an array element", node({ path: "$.messages[0]" }), "{{ index .messages 0 }}"],
    ["a key under an array element", node({ path: "$.messages[0].payload" }), "{{ (index .messages 0).payload }}"],
    ["a key that is not an identifier", node({ path: '$["tenant-id"]' }), '{{ index . "tenant-id" }}'],
    [
      "an element of an element",
      node({ path: "$.rows[1][2]" }),
      "{{ index (index .rows 1) 2 }}",
    ],
    [
      "a non-identifier key under a nested key",
      node({ path: '$.messages[0]["tenant-id"]' }),
      '{{ index (index .messages 0) "tenant-id" }}',
    ],
  ])("reads %s off the document", (_label, input, expected) => {
    expect(goTemplatePathFor(input)).toBe(expected);
  });

  it("decodes a column that holds JSON as text before reading inside it", () => {
    const inside = node({
      path: "$.policy.number",
      root: "payload",
      origin: { path: "$.payload", kind: "object" },
    });

    expect(goTemplatePathFor(inside)).toBe("{{ (data.JSON .payload).policy.number }}");
  });

  it("uses the array decoder for an encoded array", () => {
    const inside = node({ path: "$[0].key", root: "tags", origin: { path: "$.tags", kind: "array" } });

    expect(goTemplatePathFor(inside)).toBe('{{ (index (data.JSONArray .tags) 0).key }}');
  });

  it("yields the decoded document when the node itself is the encoded column", () => {
    const column = node({ path: "$.payload", value: '{"a":1}' });

    expect(goTemplatePathFor(column)).toBe("{{ data.JSON .payload }}");
  });

  it("preserves closing brackets in tree keys and encoded origins", async () => {
    const tree = createLazyJSONPathTree({ "a]b": 1, "encoded]column": JSON.stringify({ "x]y": 2 }) });
    const [value, payload] = await tree.loadChildren(tree.roots[0]!);
    const [nested] = await tree.loadChildren(payload!);

    expect([value, payload, nested].map((entry) => goTemplatePathFor(entry!))).toEqual([
      '{{ index . "a]b" }}',
      '{{ data.JSON (index . "encoded]column") }}',
      '{{ index (data.JSON (index . "encoded]column")) "x]y" }}',
    ]);
  });
});
