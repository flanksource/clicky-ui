import { describe, expect, it } from "vitest";
import { carryOverToBranch, matchedUnionBranch } from "./json-schema-form-union-model";
import type { JsonSchemaProperty } from "./json-schema-form-types";

describe("union branch matching", () => {
  it("needs a discriminator an unconditional allOf member requires", () => {
    const lint: JsonSchemaProperty = {
      type: "object",
      title: "lint",
      allOf: [{ required: ["kind"], properties: { kind: { const: "lint" } } }],
    };
    const exec: JsonSchemaProperty = { type: "object", title: "exec", properties: { name: { type: "string" } } };

    expect(matchedUnionBranch({ oneOf: [lint, exec] }, { name: "x" })).toBe(exec);
    expect(matchedUnionBranch({ oneOf: [lint, exec] }, { kind: "lint" })).toBe(lint);
  });

  it("reads only a value's own keys, never Object.prototype's", () => {
    const test: JsonSchemaProperty = { type: "object", required: ["constructor"], properties: { constructor: { const: "x" } } };

    expect(matchedUnionBranch({ oneOf: [test, { type: "object" }] }, {})).not.toBe(test);
  });
});

describe("carryOverToBranch", () => {
  it.each(["suite", null, 5])("keeps only compatible nullable values (%j)", (name) => {
    const target: JsonSchemaProperty = {
      type: "object",
      properties: { kind: { const: "lint" }, name: { type: ["string", "null"] } },
    };
    expect(carryOverToBranch(target, { kind: "test", name })).toEqual(
      typeof name === "number" ? { kind: "lint" } : { kind: "lint", name },
    );
  });
  it("keeps only the fields the target branch itself declares", () => {
    const lint: JsonSchemaProperty = { type: "object", properties: { kind: { const: "lint" }, name: { type: "string" } } };

    expect(carryOverToBranch(lint, { kind: "test", name: "suite", paths: ["./x"], constructor: "y" })).toEqual({ kind: "lint", name: "suite" });
  });
});
