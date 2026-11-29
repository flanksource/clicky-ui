import { describe, expect, it, vi } from "vitest";
import { createLazyJSONPathTree } from "../../components/jsonPathTree";
import type { EvalRequest } from "../../expressions/playground/api.ts";
import {
  celPlaygroundEvaluator,
  celPlaygroundExamples,
  celPlaygroundExpectation,
  celPlaygroundFormatPath,
  celScopeBindings,
} from "./celPlayground";
import { profileCelEnvironment, type CelEnvironment, type CelResponse } from "./celExpression";

const ROW = { message: "Timeout after 5006ms", level: "ERROR" };
const EXPRESSION = 'int(row.message.split("after ")[1].split("ms")[0])';

function environmentAnswering(response: CelResponse | Error): CelEnvironment {
  return {
    ...profileCelEnvironment("row"),
    evaluate: vi.fn(async () => {
      if (response instanceof Error) throw response;
      return response;
    }),
  };
}

function request(source: string, input: string): EvalRequest {
  return { language: "cel", source, input };
}

describe("celPlaygroundEvaluator", () => {
  it("evaluates the parsed input as a single row on the environment's own engine", async () => {
    const environment = environmentAnswering({ results: [{ index: 0, value: 5006, type: "int" }] });

    const response = await celPlaygroundEvaluator(environment)(request(EXPRESSION, JSON.stringify(ROW, null, 2)));

    expect(environment.evaluate).toHaveBeenCalledWith(EXPRESSION, [ROW]);
    expect(response).toEqual({ result: "5006", value: 5006, type: "int", durationMs: expect.any(Number) });
  });

  it("reads YAML input as well as JSON", async () => {
    const environment = environmentAnswering({ results: [{ index: 0, value: "ERROR", type: "string" }] });

    await celPlaygroundEvaluator(environment)(request("row.level", "message: Timeout after 5006ms\nlevel: ERROR"));

    expect(environment.evaluate).toHaveBeenCalledWith("row.level", [ROW]);
  });

  it("renders a structured value as JSON text and keeps the value itself", async () => {
    const value = { status: "OPEN" };
    const environment = environmentAnswering({ results: [{ index: 0, value, type: "map" }] });

    const response = await celPlaygroundEvaluator(environment)(request("row.meta", "{}"));

    expect(response).toMatchObject({ result: '{"status":"OPEN"}', value, type: "map" });
  });

  it("answers an empty result for a row the expression reads nothing from", async () => {
    const environment = environmentAnswering({ results: [{ index: 0, type: "null" }] });

    const response = await celPlaygroundEvaluator(environment)(request("row.missing", "{}"));

    expect(response).toMatchObject({ result: "", type: "null" });
    expect(response.error).toBeUndefined();
  });

  it("reports the engine's per-row failure as the error", async () => {
    const environment = environmentAnswering({ results: [{ index: 0, error: "undeclared reference to 'nope'" }] });

    const response = await celPlaygroundEvaluator(environment)(request("nope", "{}"));

    expect(response).toMatchObject({ result: "", error: { message: "undeclared reference to 'nope'" } });
  });

  it("translates a decoder mistake into what to do about it", async () => {
    const environment = environmentAnswering({
      results: [
        {
          index: 0,
          error: "cannot unmarshal !!seq into map[string]interface {}: [{a 1}]",
        },
      ],
    });

    const response = await celPlaygroundEvaluator(environment)(request('row.tags.JSON()', "{}"));

    expect(response.error?.message).toBe(
      "That value is a JSON array. JSON() decodes an object — use JSONArray(), then index or filter it.",
    );
  });

  it("reports a request the engine refused outright", async () => {
    const environment = environmentAnswering({ results: [], error: "expression is empty" });

    const response = await celPlaygroundEvaluator(environment)(request("", "{}"));

    expect(response.error).toEqual({ message: "expression is empty" });
  });

  it("does not claim success when the engine returned no result for the row", async () => {
    const environment = environmentAnswering({ results: [] });

    const response = await celPlaygroundEvaluator(environment)(request("row", "{}"));

    expect(response.error?.message).toBe("The engine returned no result for the input row.");
  });

  it("answers an error, without calling the engine, for input that does not parse", async () => {
    const environment = environmentAnswering({ results: [] });

    const response = await celPlaygroundEvaluator(environment)(request("row", "a: [unterminated"));

    expect(response.error?.message).toMatch(/^The input is not valid YAML or JSON: /);
    expect(environment.evaluate).not.toHaveBeenCalled();
  });

  it.each([
    ["a list", "- a\n- b"],
    ["a scalar", "just text"],
  ])("answers an error, without calling the engine, when the input is %s rather than a row", async (_name, input) => {
    const environment = environmentAnswering({ results: [] });

    const response = await celPlaygroundEvaluator(environment)(request("row", input));

    expect(response.error?.message).toBe("The input must be a YAML or JSON mapping: one row, whose keys are the row's fields.");
    expect(environment.evaluate).not.toHaveBeenCalled();
  });

  it("surfaces a transport failure as an error answer naming the environment", async () => {
    const environment = environmentAnswering(new Error("HTTP 502"));

    const response = await celPlaygroundEvaluator(environment)(request("row", "{}"));

    expect(response.error?.message).toBe("Row scope could not evaluate the expression: HTTP 502");
  });
});

describe("celPlaygroundExpectation", () => {
  it("judges nothing for an expression that computes a value", () => {
    expect(celPlaygroundExpectation(profileCelEnvironment("row"))).toBeUndefined();
  });

  const predicate = celPlaygroundExpectation({ ...profileCelEnvironment("row"), predicate: true });

  it("offers true and false as the answers a filter can give", () => {
    expect(predicate?.options).toEqual([{ value: "true" }, { value: "false" }]);
  });

  it.each([
    ["a bool", { value: true, type: "bool" }, []],
    ["false", { value: false, type: "bool" }, []],
    ["an int", { value: 3, type: "int" }, ["A filter must return true or false, not int."]],
    ["null", { value: null, type: "null" }, ["A filter must return true or false, not null."]],
  ])("judges %s", (_name, answer, issues) => {
    expect(predicate?.validate?.({ result: String(answer.value), durationMs: 0, ...answer })).toEqual(issues);
  });
});

describe("celScopeBindings", () => {
  it("lists the batch variables other than the row", () => {
    expect(celScopeBindings(profileCelEnvironment("batch"), undefined).map((binding) => binding.name)).toEqual([
      "batch",
      "first",
      "last",
      "count",
    ]);
  });

  it("lists the boundary variables other than the row", () => {
    expect(celScopeBindings(profileCelEnvironment("boundary"), undefined).map((binding) => binding.name)).toEqual([
      "prev",
      "index",
    ]);
  });

  it("does not list the row's own fields, which the input document already shows", () => {
    const names = celScopeBindings(profileCelEnvironment("row"), ROW).map((binding) => binding.name);

    expect(names).toEqual(["span"]);
  });

  it("lists a host environment's variables, whose rowName is empty", () => {
    const environment: CelEnvironment = {
      id: "access-rule",
      label: "Access rule",
      rowName: "",
      bindings: () => [
        { name: "user", detail: "string · the signed-in login" },
        { name: "groups", detail: "list · the user's groups" },
      ],
      evaluate: vi.fn(),
    };

    expect(celScopeBindings(environment, undefined).map((binding) => binding.name)).toEqual(["user", "groups"]);
  });
});

describe("celPlaygroundFormatPath", () => {
  async function node(row: Record<string, unknown>, ...keys: string[]) {
    const tree = createLazyJSONPathTree(row, { keyPrefix: "input" });
    let current = tree.roots[0]!;
    for (const key of keys) {
      const children = await tree.loadChildren(current);
      current = children.find((child) => child.path.endsWith(key))!;
    }
    return current;
  }

  it("names a field through the row binding", async () => {
    const format = celPlaygroundFormatPath(profileCelEnvironment("row"));

    expect(format(["message"], await node(ROW, "message"))).toBe("row.message");
  });

  it("indexes a key CEL cannot read with a dot", async () => {
    const format = celPlaygroundFormatPath(profileCelEnvironment("row"));
    const row = { "@timestamp": "2026-01-01" };

    expect(format(["@timestamp"], await node(row, '["@timestamp"]'))).toBe('row["@timestamp"]');
  });

  it("decodes a JSON-encoded column on the way in, with the decoder its contents need", async () => {
    const format = celPlaygroundFormatPath(profileCelEnvironment("row"));
    const row = { payload: '{"user":{"email":"a@example.com"}}' };

    expect(format([], await node(row, "payload", "user"))).toBe("row.payload.JSON().user");
  });

  it("names a field bare where the environment binds the row's keys as variables", async () => {
    const format = celPlaygroundFormatPath({ ...profileCelEnvironment("row"), rowName: "" });

    expect(format(["groups"], await node({ groups: ["OM Super"] }, "groups"))).toBe("groups");
  });

  it("has no name for the whole document where the row is not bound as a variable", async () => {
    const format = celPlaygroundFormatPath({ ...profileCelEnvironment("row"), rowName: "" });

    expect(format([], await node(ROW))).toBe("");
  });
});

describe("celPlaygroundExamples", () => {
  const input = "{}";

  it("derives per-field examples from the first sampled row, on the row binding", () => {
    const examples = celPlaygroundExamples(profileCelEnvironment("row"), [{ level: "ERROR" }], input);

    expect(examples).toEqual([
      { name: "level · Read it", language: "cel", source: "row.level", input },
      { name: "level · Convert to text", language: "cel", source: "string(row.level)", input },
    ]);
  });

  it("derives only tests for a filter, which must return a bool", () => {
    const environment = { ...profileCelEnvironment("row"), predicate: true };

    const sources = celPlaygroundExamples(environment, [{ level: "ERROR" }], input).map((example) => example.source);

    expect(sources).toEqual(['row.level == "ERROR"', 'row.level != "ERROR"']);
  });

  it("reaches into a JSON-encoded column with the decoder its value needs", () => {
    const examples = celPlaygroundExamples(
      profileCelEnvironment("row"),
      [{ refs: JSON.stringify([{ name: "a" }]) }],
      input,
    );

    expect(examples.map((example) => example.source)).toContain("row.refs.JSONArray()[0]");
  });

  it("skips a key that is not a variable where the row's keys are the only way in", () => {
    const environment = { ...profileCelEnvironment("row"), rowName: "" };

    const names = celPlaygroundExamples(environment, [{ "@timestamp": "x", user: "alice" }], input).map(
      (example) => example.name,
    );

    expect(names.every((name) => name.startsWith("user"))).toBe(true);
  });

  it("offers nothing when nothing was sampled", () => {
    expect(celPlaygroundExamples(profileCelEnvironment("row"), [], input)).toEqual([]);
  });
});
