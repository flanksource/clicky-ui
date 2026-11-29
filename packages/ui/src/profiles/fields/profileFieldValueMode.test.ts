import { describe, expect, it } from "vitest";
import {
  fieldModeLabel,
  patchForValueMode,
  valueModeOf,
} from "./profileFieldValueMode";

describe("valueModeOf", () => {
  it.each([
    ["a bare column reads the row key of its own name", { name: "level" }, "field"],
    ["a source renames a row key", { name: "level", source: "log.level" }, "field"],
    ["a cel expression computes the value", { name: "level", cel: "row.a" }, "cel"],
    ["a jsonpath selects from the row", { name: "level", jsonpath: "$.a" }, "jsonpath"],
    [
      "a jsonpath rooted at a source is still a jsonpath column",
      { name: "level", jsonpath: "$.a", source: "payload" },
      "jsonpath",
    ],
  ])("%s", (_label, column, mode) => {
    expect(valueModeOf(column)).toEqual({ mode });
  });

  it.each([
    [{ name: "x", cel: "row.a", source: "a" }, ["cel", "source"]],
    [{ name: "x", cel: "row.a", jsonpath: "$.a" }, ["cel", "jsonpath"]],
    [
      { name: "x", cel: "row.a", jsonpath: "$.a", source: "a" },
      ["cel", "jsonpath", "source"],
    ],
  ])("reports %j as invalid rather than picking one mode", (column, keys) => {
    const result = valueModeOf(column);
    expect(result.mode).toBe("invalid");
    expect(result).toMatchObject({ keys });
    for (const key of keys) {
      expect((result as { message: string }).message).toContain(key);
    }
  });
});

describe("patchForValueMode", () => {
  it("clears the other modes' keys, so the column never carries two", () => {
    expect(
      patchForValueMode({ current: { mode: "field" }, target: "cel" }),
    ).toStrictEqual({ source: undefined, jsonpath: undefined });
    expect(
      patchForValueMode({ current: { mode: "cel" }, target: "jsonpath" }),
    ).toStrictEqual({ cel: undefined, source: undefined });
    expect(
      patchForValueMode({ current: { mode: "jsonpath" }, target: "field" }),
    ).toStrictEqual({ cel: undefined, jsonpath: undefined, source: undefined });
  });

  it("starts the new mode empty even for the source key the field and jsonpath modes share", () => {
    // A source renames in field mode and roots the path in jsonpath mode: the
    // same string means something else, so it does not carry across.
    const patch = patchForValueMode({
      current: { mode: "field" },
      target: "jsonpath",
    });
    expect(patch).toHaveProperty("source", undefined);
    expect(Object.keys(patch)).toContain("source");
  });

  it("from an invalid column keeps the chosen mode's own keys and clears the rest", () => {
    const invalid = {
      mode: "invalid" as const,
      keys: ["cel", "source"],
      message: "",
    };
    expect(
      patchForValueMode({ current: invalid, target: "cel" }),
    ).toStrictEqual({ source: undefined, jsonpath: undefined });
    expect(
      patchForValueMode({ current: invalid, target: "field" }),
    ).toStrictEqual({ cel: undefined, jsonpath: undefined });
  });

  it("does nothing when the mode is already the target", () => {
    expect(
      patchForValueMode({ current: { mode: "cel" }, target: "cel" }),
    ).toStrictEqual({});
  });
});

describe("fieldModeLabel", () => {
  it.each([
    ["opensearch", "OpenSearch field"],
    ["opentelemetry", "OpenSearch field"],
    ["sql", "Column"],
    ["prometheus", "Field"],
    [undefined, "Field"],
  ])("labels the %s provider's field mode %s", (provider, label) => {
    expect(fieldModeLabel(provider)).toBe(label);
  });
});
