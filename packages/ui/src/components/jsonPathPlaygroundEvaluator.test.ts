import { describe, expect, it, vi } from "vitest";
import type { EvalRequest } from "../expressions/playground/api.ts";
import { jsonPathPlaygroundEvaluator } from "./jsonPathPlaygroundEvaluator";
import type { JSONPathEvalRequest, JSONPathEvalResult } from "./jsonPathPlaygroundContext";

const ROW = { metadata: { email: "ada@example.com" }, tags: ["a", "b"] };

function request(source: string, input: string): EvalRequest {
  return { language: "jsonpath", source, input };
}

function evaluating(result: JSONPathEvalResult | Error) {
  return vi.fn(async (_request: JSONPathEvalRequest) => {
    if (result instanceof Error) throw result;
    return result;
  });
}

describe("jsonPathPlaygroundEvaluator", () => {
  it("evaluates the path against the parsed input row, on the evaluator the field was given", async () => {
    const evaluate = evaluating({ matches: ["ada@example.com"], count: 1 });

    await jsonPathPlaygroundEvaluator({ evaluate, root: () => undefined })(
      request("$.metadata.email", JSON.stringify(ROW, null, 2)),
    );

    expect(evaluate).toHaveBeenCalledWith({ jsonpath: "$.metadata.email", row: ROW });
  });

  it("roots the path at the column it is currently written against", async () => {
    const evaluate = evaluating({ matches: [], count: 0 });
    let root: string | undefined = "payload";

    const run = jsonPathPlaygroundEvaluator({ evaluate, root: () => root });
    await run(request("$.user", "{}"));
    root = undefined;
    await run(request("$.user", "{}"));

    expect(evaluate.mock.calls.map(([call]) => call.source)).toEqual(["payload", undefined]);
  });

  it("answers the single match itself, typed as what it is", async () => {
    const evaluate = evaluating({ matches: ["ada@example.com"], count: 1 });

    const response = await jsonPathPlaygroundEvaluator({ evaluate, root: () => undefined })(request("$.a", "{}"));

    expect(response).toEqual({ result: "ada@example.com", value: "ada@example.com", type: "string", durationMs: expect.any(Number) });
  });

  it("answers several matches as the list of them", async () => {
    const evaluate = evaluating({ matches: ["a", "b"], count: 2 });

    const response = await jsonPathPlaygroundEvaluator({ evaluate, root: () => undefined })(request("$.tags[*]", "{}"));

    expect(response).toMatchObject({ result: '["a","b"]', value: ["a", "b"], type: "array" });
  });

  it("answers an empty result when the path selects nothing", async () => {
    const evaluate = evaluating({ matches: [], count: 0 });

    const response = await jsonPathPlaygroundEvaluator({ evaluate, root: () => undefined })(request("$.nope", "{}"));

    expect(response).toMatchObject({ result: "" });
    expect(response.error).toBeUndefined();
    expect(response.type).toBeUndefined();
  });

  it("reports the evaluator's parse error rather than a path that matched nothing", async () => {
    const evaluate = evaluating({ matches: [], count: 0, error: 'jsonpath "$.[" is invalid: expected a child name' });

    const response = await jsonPathPlaygroundEvaluator({ evaluate, root: () => undefined })(request("$.[", "{}"));

    expect(response.error).toEqual({ message: 'jsonpath "$.[" is invalid: expected a child name' });
  });

  it("hands every evaluation, error or not, to the caller that reports match counts", async () => {
    const onEvaluated = vi.fn();
    const answers: JSONPathEvalResult[] = [
      { matches: ["x"], count: 1, filterField: "metadata.email" },
      { matches: [], count: 0, error: "invalid" },
    ];
    const evaluate = vi.fn(async () => answers.shift()!);
    const run = jsonPathPlaygroundEvaluator({ evaluate, root: () => undefined, onEvaluated });

    await run(request("$.a", "{}"));
    await run(request("$.[", "{}"));

    expect(onEvaluated.mock.calls).toEqual([
      [{ matches: ["x"], count: 1, filterField: "metadata.email" }],
      [{ matches: [], count: 0, error: "invalid" }],
    ]);
  });

  it("answers an error, without evaluating, for input that does not parse", async () => {
    const evaluate = evaluating({ matches: [], count: 0 });

    const response = await jsonPathPlaygroundEvaluator({ evaluate, root: () => undefined })(request("$.a", "a: [unterminated"));

    expect(response.error?.message).toMatch(/^The input is not valid YAML or JSON: /);
    expect(evaluate).not.toHaveBeenCalled();
  });

  it("surfaces a transport failure as an error answer", async () => {
    const evaluate = evaluating(new Error("HTTP 502"));

    const response = await jsonPathPlaygroundEvaluator({ evaluate, root: () => undefined })(request("$.a", "{}"));

    expect(response.error?.message).toBe("The JSONPath evaluator failed: HTTP 502");
  });

  it("says plainly that a field without an evaluator can pick a path but not preview it", async () => {
    const response = await jsonPathPlaygroundEvaluator({ evaluate: undefined, root: () => undefined })(request("$.a", "{}"));

    expect(response.error?.message).toBe(
      "This field has no JSONPath evaluator, so a path can be picked from the object graph but not previewed.",
    );
  });
});
