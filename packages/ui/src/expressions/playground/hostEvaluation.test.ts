import { describe, expect, it } from "vitest";
import { evalFailure, initialInput, parseInputDocument, resultText, rowSamples } from "./hostEvaluation.ts";

describe("parseInputDocument", () => {
  it.each([
    ["JSON", '{"message":"Timeout after 5006ms","level":"ERROR"}', { message: "Timeout after 5006ms", level: "ERROR" }],
    ["YAML", "message: Timeout after 5006ms\nlevel: ERROR", { message: "Timeout after 5006ms", level: "ERROR" }],
    ["pretty JSON with an escaped tab", JSON.stringify({ line: "\tat Gateway" }, null, 2), { line: "\tat Gateway" }],
  ])("parses %s into the document it describes", (_name, input, expected) => {
    expect(parseInputDocument(input)).toEqual({ value: expected });
  });

  it.each(["", "   \n"])("refuses an empty input rather than evaluating against null (%j)", (input) => {
    expect(parseInputDocument(input)).toEqual({
      error: "The input is empty. Add a YAML or JSON document for the expression to run against.",
    });
  });

  it("reports the parser's own words for a document that does not parse", () => {
    const parsed = parseInputDocument("a: [unterminated");

    expect(parsed).toMatchObject({ error: expect.stringMatching(/^The input is not valid YAML or JSON: /) });
  });
});

describe("resultText", () => {
  it.each([
    ["null", null, ""],
    ["undefined", undefined, ""],
    ["a string, unquoted", "OPEN", "OPEN"],
    ["a number", 5006, "5006"],
    ["false", false, "false"],
    ["an object, as JSON", { a: 1 }, '{"a":1}'],
    ["a list, as JSON", [1, "x"], '[1,"x"]'],
  ])("renders %s", (_name, value, expected) => {
    expect(resultText(value)).toBe(expected);
  });
});

describe("rowSamples", () => {
  const rows = [{ user: "alice" }, { user: "bob" }];

  it("numbers rows from one and carries each as pretty JSON", () => {
    expect(rowSamples(rows)).toEqual([
      { id: "0", label: "row 1", input: JSON.stringify(rows[0], null, 2) },
      { id: "1", label: "row 2", input: JSON.stringify(rows[1], null, 2) },
    ]);
  });

  it("names rows the way the host does", () => {
    expect(rowSamples(rows, (row) => String(row.user)).map((sample) => sample.label)).toEqual(["alice", "bob"]);
  });

  it("is empty when nothing was sampled", () => {
    expect(rowSamples([])).toEqual([]);
  });
});

describe("initialInput", () => {
  it("starts from the first sampled row", () => {
    expect(initialInput(rowSamples([{ a: 1 }, { a: 2 }]))).toBe('{\n  "a": 1\n}');
  });

  it("starts from an empty document when nothing was sampled", () => {
    expect(initialInput([])).toBe("{}");
  });
});

describe("evalFailure", () => {
  it("is an error response with nothing evaluated", () => {
    expect(evalFailure("boom")).toEqual({ result: "", durationMs: 0, error: { message: "boom" } });
  });
});
