import {
  literalSegments,
  type JSONPathNode,
  type LazyJSONPathTree,
} from "../../../components/jsonPathTree";
import type { ObjectGraphNode } from "../../../data/ObjectGraph";
import { kindOf } from "../../lang/index.ts";

/** An `ObjectGraphNode` that keeps the tree node it came from, for lazy loading. */
export interface GraphNode extends ObjectGraphNode {
  metadata?: { node: JSONPathNode };
}

/**
 * Maps one lazy-tree node to a graph row.
 *
 * Two of the tree's fields do not mean what their names suggest here. `key` is a
 * namespaced identity, not a display name, so the label comes off the end of the
 * path instead. And `kind` is structural — object, array, scalar — so a scalar's
 * own type is read from the value: `string` against `number` is the distinction
 * that decides whether an expression needs quotes.
 *
 * Whether a node opens is the tree's call, not the node's kind: a string that
 * holds JSON is a scalar to look at and a document to walk, and providers keep
 * their most interesting fields in exactly such a column.
 */
export function toGraphNode(node: JSONPathNode, tree: Pick<LazyJSONPathTree, "expandable">): GraphNode {
  const container = node.kind === "object" || node.kind === "array";
  const scalar = node.kind === "scalar";
  // Keys are omitted rather than set to undefined: `exactOptionalPropertyTypes`
  // treats the two as different, and ObjectGraph's optional fields mean absent.
  return {
    id: node.key,
    label: labelOf(node),
    path: node.path,
    kind: node.kind,
    ...(scalar || container ? { type: kindOf(node.value) } : {}),
    ...(scalar ? { value: scalarValue(node.value) } : {}),
    ...(scalar ? {} : { raw: node.summary }),
    expandable: tree.expandable(node),
    metadata: { node },
  };
}

/** The last segment of the node's path — the root has none, and is `$`. */
function labelOf(node: JSONPathNode): string {
  if (node.kind === "more") return "…";
  const segments = literalSegments(node.path);
  const last = segments?.[segments.length - 1];
  return last === undefined ? node.path : String(last);
}

function scalarValue(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  const type = typeof value;
  if (type === "string" || type === "number" || type === "boolean") {
    return value as string | number | boolean;
  }
  return String(value);
}
