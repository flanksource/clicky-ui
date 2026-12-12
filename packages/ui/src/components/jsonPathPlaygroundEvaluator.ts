import type { EvalRequest, EvalResponse } from "../expressions/playground/api.ts";
import { evalFailure, parseInputDocument, resultText } from "../expressions/playground/hostEvaluation.ts";
import type { JSONPathEvalRequest, JSONPathEvalResult } from "./jsonPathPlaygroundContext";

export interface JSONPathPlaygroundEvaluatorOptions {
  /** The field's evaluator; absent where the field can only browse. */
  evaluate: ((request: JSONPathEvalRequest) => Promise<JSONPathEvalResult>) | undefined;
  /**
   * The column the path is rooted at, read when each evaluation starts: picking
   * a node out of a JSON-encoded column changes it between two runs.
   */
  root: () => string | undefined;
  /** Sees each evaluation as the field's evaluator answered it. */
  onEvaluated?: (result: JSONPathEvalResult) => void;
}

function typeName(value: unknown): string {
  if (value === null) return "null";
  return Array.isArray(value) ? "array" : typeof value;
}

/**
 * Evaluates the playground's input as one row, on the evaluator the field was
 * given — the backend that will read the path for real, not a browser stand-in.
 *
 * One match answers as itself and several as the list of them, which is how the
 * dialog always presented a result; none answers an empty result, so the
 * samples view calls a path that selects nothing "empty" rather than "valid".
 */
export function jsonPathPlaygroundEvaluator({
  evaluate,
  root,
  onEvaluated,
}: JSONPathPlaygroundEvaluatorOptions): (request: EvalRequest) => Promise<EvalResponse> {
  return async ({ source, input = "" }) => {
    if (!evaluate) {
      return evalFailure(
        "This field has no JSONPath evaluator, so a path can be picked from the object graph but not previewed.",
      );
    }
    const parsed = parseInputDocument(input);
    if ("error" in parsed) return evalFailure(parsed.error);

    const column = root();
    const started = performance.now();
    let result: JSONPathEvalResult;
    try {
      result = await evaluate({ jsonpath: source, ...(column === undefined ? {} : { source: column }), row: parsed.value });
    } catch (cause) {
      return evalFailure(`The JSONPath evaluator failed: ${(cause as Error).message}`);
    }
    const durationMs = performance.now() - started;
    onEvaluated?.(result);

    if (result.error) return { ...evalFailure(result.error), durationMs };
    if (result.count === 0) return { result: "", durationMs };

    const value = result.count === 1 ? result.matches[0] : result.matches;
    return { result: resultText(value), value, type: typeName(value), durationMs };
  };
}
