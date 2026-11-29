import { describe, expect, it } from "vitest";

import type { JsonSchemaProperty } from "../../components/json-schema-form-types";
import {
  configOverrides,
  effectiveConfig,
  effectiveType,
  pagingBlock,
  processorCatalog,
  reorder,
  resolveConfig,
  validateProcessor,
  type ProcessorPreset,
} from "./processorConfig";
import processorsSchema from "./processorsSchema.fixture.json";

const CATALOG = processorCatalog(processorsSchema as JsonSchemaProperty);

const JAVA: ProcessorPreset = {
  type: "cel.batch",
  title: "Java stack trace merge",
  config: {
    partition: ["pod", "container"],
    order: "desc",
    continuation: '(row.message + "").matches("^\\\\s*at\\\\s")',
    when: "count > 1",
    keep: "first",
    set: { message: "dyn(batch)", stack_depth: "count - 1" },
  },
};

const DEDUPE: ProcessorPreset = {
  type: "cel.dedupe",
  title: "Collapse repeated log lines",
  config: { partition: ["hash"], keep: "first", set: { count: "count" } },
};

describe("processor configuration", () => {
  it("shows every inherited key and marks an override", () => {
    const resolved = resolveConfig(
      { use: "java.stacktrace", config: { partition: ["pod"] } },
      JAVA,
    );

    expect(effectiveType({ use: "java.stacktrace" }, JAVA)).toBe("cel.batch");
    expect(effectiveConfig({ use: "java.stacktrace" }, JAVA)).toEqual(
      JAVA.config,
    );
    expect(resolved.find((entry) => entry.key === "partition")).toEqual({
      key: "partition",
      value: ["pod"],
      origin: "override",
      presetValue: ["pod", "container"],
    });
    expect(resolved.find((entry) => entry.key === "continuation")?.origin).toBe(
      "preset",
    );
  });

  it("validates settings against the config schema the processor declares", () => {
    expect(
      validateProcessor(
        { type: "logs.parse", config: { format: "json" } },
        CATALOG,
      ),
    ).toEqual([]);
    expect(
      validateProcessor(
        { type: "logs.parse", config: { format: "ndjson" } },
        CATALOG,
      )[0]?.key,
    ).toBe("format");
    expect(
      validateProcessor({ type: "cel.dedupe", config: { max: -1 } }, CATALOG),
    ).toEqual([
      {
        key: "partition",
        severity: "error",
        message: "cel.dedupe requires partition.",
      },
      { key: "max", severity: "error", message: "max cannot be below 0." },
    ]);
    expect(
      validateProcessor(
        { use: "logs.dedupe", config: { partitions: ["hash"] } },
        CATALOG,
      )[0],
    ).toMatchObject({
      key: "partitions",
      severity: "warning",
    });
  });

  it("keeps only the settings that differ from the preset", () => {
    expect(
      configOverrides(
        { partition: ["hash"], keep: "last", set: { count: "count" }, when: "" },
        DEDUPE,
      ),
    ).toEqual({ keep: "last" });
  });

  it("reports only processors that still require a whole result", () => {
    expect(pagingBlock("cel.dedupe")).toBeUndefined();
    expect(pagingBlock("cel.batch")).toBeUndefined();
    expect(pagingBlock("sqlite.merge")?.kind).toBe("inherent");
    expect(pagingBlock("logs.parse")).toBeUndefined();
  });

  it("moves a processor without changing the other stages", () => {
    expect(reorder(["parse", "stack", "dedupe"], 2, 0)).toEqual([
      "dedupe",
      "parse",
      "stack",
    ]);
  });
});
