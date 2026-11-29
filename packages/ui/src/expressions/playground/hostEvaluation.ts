import { parse } from "yaml";
import type { EvalResponse, PlaygroundSample } from "./api.ts";

/**
 * Pieces a host needs to run the playground on its own evaluator.
 *
 * The playground evaluates text against text: a source and an input document,
 * answering with a rendered string. A host that evaluates somewhere else — a
 * profile service, an RPC — has rows (objects) and answers with values, so
 * these convert between the two without each host re-deriving the rules.
 */

/** An error answer: nothing was evaluated, and the author is told why. */
export function evalFailure(message: string): EvalResponse {
  return { result: "", durationMs: 0, error: { message } };
}

export type ParsedDocument = { value: unknown } | { error: string };

/**
 * The input pane's text as a document. JSON is valid YAML, so one parser reads
 * both — the same way the Go evaluator's `parseInput` does.
 *
 * An empty input is an error rather than null: evaluating against nothing and
 * reporting a clean result is how a wrong expression looks right.
 */
export function parseInputDocument(input: string): ParsedDocument {
  if (input.trim() === "") {
    return { error: "The input is empty. Add a YAML or JSON document for the expression to run against." };
  }
  try {
    return { value: parse(input) as unknown };
  } catch (cause) {
    return { error: `The input is not valid YAML or JSON: ${(cause as Error).message}` };
  }
}

/**
 * A value as the playground's `result` string.
 *
 * Null is the empty string, not "null": the samples view calls a blank result
 * "empty", which is exactly what an expression that read nothing should be.
 */
export function resultText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * Sampled rows as the playground's samples: the row as pretty JSON, named by
 * the host or by position.
 */
export function rowSamples<Row = unknown>(
  rows: readonly Row[],
  label?: (row: Row, index: number) => string,
): PlaygroundSample[] {
  return rows.map((row, index) => ({
    id: String(index),
    label: label?.(row, index) ?? `row ${index + 1}`,
    input: JSON.stringify(row, null, 2),
  }));
}

/** Where the input pane opens: the first sampled row, or an empty document. */
export function initialInput(samples: readonly PlaygroundSample[]): string {
  return samples[0]?.input ?? "{}";
}
