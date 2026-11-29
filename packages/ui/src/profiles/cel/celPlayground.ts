import { appendJSONPath, buildJSONPathNode, type JSONPathNode } from "../../components/jsonPathTree";
import type { EvalRequest, EvalResponse, Example, ResultExpectation } from "../../expressions/playground/api.ts";
import { evalFailure, parseInputDocument, resultText } from "../../expressions/playground/hostEvaluation.ts";
import { celExamplesFor } from "./celExamples";
import { explainCelError, isIdentifier, type Binding, type CelEnvironment, type CelResponse } from "./celExpression";
import { celPathFor } from "./celPath";

/**
 * What the expression playground needs from a CEL environment.
 *
 * The playground evaluates text against text; an environment evaluates rows on
 * the engine that will run them for real. These are the seams between the two,
 * kept apart from the dialog so each can be asserted without a DOM.
 */

/** How many of the first row's fields seed the "Load an example" list. */
const EXAMPLE_FIELD_LIMIT = 8;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Evaluates the playground's input as one row, on the environment's engine.
 *
 * Both of the author's likely mistakes — an input that does not parse, and one
 * that parses to something other than a row — answer as errors without a
 * request: there is nothing the engine could usefully say about them.
 */
export function celPlaygroundEvaluator(environment: CelEnvironment): (request: EvalRequest) => Promise<EvalResponse> {
  return async ({ source, input = "" }) => {
    const parsed = parseInputDocument(input);
    if ("error" in parsed) return evalFailure(parsed.error);
    if (!isRecord(parsed.value)) {
      return evalFailure("The input must be a YAML or JSON mapping: one row, whose keys are the row's fields.");
    }

    const started = performance.now();
    let response: CelResponse;
    try {
      response = await environment.evaluate(source, [parsed.value]);
    } catch (cause) {
      return evalFailure(`${environment.label} could not evaluate the expression: ${(cause as Error).message}`);
    }
    const durationMs = performance.now() - started;

    if (response.error) return { ...evalFailure(response.error), durationMs };
    const answer = response.results.find((result) => result.index === 0);
    if (!answer) return { ...evalFailure("The engine returned no result for the input row."), durationMs };
    // The engine's words are in the vocabulary of the Go library underneath it;
    // explainCelError says what to do about the ones that are common.
    if (answer.error) return { ...evalFailure(explainCelError(answer.error, source).message), durationMs };

    return {
      result: resultText(answer.value),
      ...(answer.value === undefined ? {} : { value: answer.value }),
      ...(answer.type ? { type: answer.type } : {}),
      durationMs,
    };
  };
}

/**
 * What a filter's result is going into: a bool. A predicate that returns
 * anything else is one the engine refuses, so the playground says so beside the
 * result rather than leaving it to surface when the profile runs.
 */
export function celPlaygroundExpectation(environment: CelEnvironment): ResultExpectation | undefined {
  if (!environment.predicate) return undefined;
  return {
    options: [{ value: "true" }, { value: "false" }],
    rules: ["Boolean"],
    validate: (response) =>
      typeof response.value === "boolean"
        ? []
        : [`A filter must return true or false, not ${response.type ?? typeof response.value}.`],
  };
}

/**
 * The variables the expression may name that the input document cannot show.
 *
 * A batch scope sees `batch`, `first`, `last` and `count`; a boundary sees
 * `prev` and `index`. They are not keys of the sampled row, so the playground's
 * completion and object graph cannot offer them. The row's own fields carry a
 * value and are left to the document; the row binding is the input itself.
 */
export function celScopeBindings(environment: CelEnvironment, row: Record<string, unknown> | undefined): Binding[] {
  return environment
    .bindings(row)
    .filter((binding) => binding.value === undefined && binding.name !== environment.rowName);
}

/**
 * The object graph's insertion, in CEL.
 *
 * The node, not just its path segments, is what gets the right accessor: inside
 * a JSON-encoded column the path restarts at `$`, and reaching it means decoding
 * the column first — `celPathFor` knows the boundary and the decoder it needs.
 */
export function celPlaygroundFormatPath(environment: CelEnvironment): (segments: Array<string | number>, node: JSONPathNode) => string {
  return (_segments, node) => celPathFor(node, environment.rowName);
}

/**
 * "Load an example" entries drawn from the first sampled row's own values, so
 * the decoder an example carries is the one that value needs.
 *
 * Loading one replaces the input with `input` as well as the source: an example
 * is written against a particular row.
 */
export function celPlaygroundExamples(
  environment: CelEnvironment,
  rows: ReadonlyArray<Record<string, unknown>>,
  input: string,
): Example[] {
  const [first] = rows;
  if (!first) return [];

  return (
    Object.keys(first)
      // Where the row has no name, its keys are the only way in, so a key that
      // is not an identifier has no accessor to build an example from.
      .filter((key) => environment.rowName !== "" || isIdentifier(key))
      .slice(0, EXAMPLE_FIELD_LIMIT)
      .flatMap((key) => {
        const value = first[key];
        const node = buildJSONPathNode(value, appendJSONPath("$", key), 0, { maxDepth: 0 });
        const accessor = celPathFor(node, environment.rowName);
        return celExamplesFor(accessor, value, { predicate: environment.predicate }).map(
          (example): Example => ({
            name: `${key} · ${example.label}`,
            language: "cel",
            source: example.expression,
            input,
          }),
        );
      })
  );
}
