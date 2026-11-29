import { describe, expect, it } from "vitest";
import { createLazyJSONPathTree } from "../../../components/jsonPathTree";
import { toGraphNode } from "./graphNodes.ts";

describe("toGraphNode", () => {
  const tree = createLazyJSONPathTree({ meta: { id: 1 }, payload: '{"status":"OPEN"}', note: "OPEN" }, { keyPrefix: "input" });

  async function child(label: string) {
    const children = await tree.loadChildren(tree.roots[0]!);
    return children.find((node) => node.path === `$.${label}`)!;
  }

  it("opens an object", async () => {
    expect(toGraphNode(await child("meta"), tree).expandable).toBe(true);
  });

  // The playground exists to pick paths out of a row, and a column holding JSON
  // as text is where the interesting fields of a provider's row usually are.
  it("opens a column that holds JSON as text, which is a string to look at and a document to walk", async () => {
    const node = toGraphNode(await child("payload"), tree);

    expect(node).toMatchObject({ type: "string", expandable: true });
  });

  it("leaves an ordinary string as a leaf", async () => {
    expect(toGraphNode(await child("note"), tree).expandable).toBe(false);
  });

  it("keeps the tree node it came from, for lazy loading", async () => {
    const source = await child("payload");

    expect(toGraphNode(source, tree).metadata?.node).toBe(source);
  });
});
