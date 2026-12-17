/**
 * Turning a browsed JSON node into the Go template action that prints it.
 *
 * The sibling of `celPathFor`: the same tree, the same encoded-column
 * boundaries, spoken in gomplate's dialect. Fields chain with a dot, an array
 * element or a key that is not an identifier goes through `index`, and a column
 * that holds JSON as text is decoded with `data.JSON` / `data.JSONArray` before
 * anything inside it can be reached.
 */

import { literalSegments, type JSONPathNode, type JSONPathOrigin } from "../components/jsonPathTree";
import { decodedKind } from "../profiles/cel/celPath";

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * An operand of a template pipeline. `wrapped` marks a parenthesised call, whose
 * parentheses the outermost action can drop but a further field access cannot.
 */
interface Operand {
  text: string;
  wrapped: boolean;
}

const DOCUMENT: Operand = { text: ".", wrapped: false };

function appendSegment(operand: Operand, segment: string | number): Operand {
  if (typeof segment === "string" && IDENTIFIER.test(segment)) {
    return { text: operand.text === "." ? `.${segment}` : `${operand.text}.${segment}`, wrapped: false };
  }
  return { text: `(index ${operand.text} ${JSON.stringify(segment)})`, wrapped: true };
}

function decode(operand: Operand, kind: "array" | "object"): Operand {
  return { text: `(${kind === "array" ? "data.JSONArray" : "data.JSON"} ${operand.text})`, wrapped: true };
}

function walk(base: Operand, path: string): Operand {
  return (literalSegments(path) ?? []).reduce(appendSegment, base);
}

function originOperand(origin: JSONPathOrigin | undefined): Operand {
  if (!origin) return DOCUMENT;
  return decode(walk(originOperand(origin.outer), origin.path), origin.kind);
}

/**
 * The template action that reads `node` out of the document it was browsed from.
 *
 * Selecting an encoded column itself yields the decoded form rather than the
 * raw string, as in `celPathFor`: picking a column that holds a document is a
 * request for the document.
 */
export function goTemplatePathFor(node: JSONPathNode): string {
  const reached = walk(originOperand(node.origin), node.path);
  const kind = decodedKind(node.value);
  const operand = kind === undefined ? reached : decode(reached, kind);
  return `{{ ${operand.wrapped ? operand.text.slice(1, -1) : operand.text} }}`;
}
