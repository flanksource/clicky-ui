import { describe, expect, it } from "vitest";
import type { ProfileColumn } from "../wizard/profileWizardModel";
import { sampleFieldValue, sampledValues } from "./profileFieldSample";

const host: ProfileColumn = {
  name: "host",
  source: "process.tags.host.name",
  type: "string",
};

// Jaeger stores process.tags as a list until the server's unwrap rule turns it
// into an object keyed by tag, whose keys ("host.name") contain dots themselves.
// The editor only ever reads rows the server has already unwrapped.
const beforeUnwrap = { process: { tags: [{ key: "host.name", value: "cycle-0" }, { key: "host.arch", value: "amd64" }] } };
const afterUnwrap = { process: { tags: { "host.name": "cycle-0", "host.arch": "amd64" } } };

describe("sampledValues", () => {
  it.each([
    { name: "a dotted key inside an unwrapped object", row: afterUnwrap },
    { name: "a literal top-level key containing dots", row: { "process.tags.host.name": "cycle-0" } },
    { name: "nested objects walked by every segment", row: { process: { tags: { host: { name: "cycle-0" } } } } },
    { name: "a dotted key holding the rest of the path", row: { process: { "tags.host.name": "cycle-0" } } },
  ])("reads the source path through $name", ({ row }) => {
    expect(sampledValues([row], host)).toEqual(["cycle-0"]);
  });

  it("lets a literal key win over splitting, at any level", () => {
    const row = { process: { tags: { host: { name: "split" }, "host.name": "literal" } } };
    expect(sampledValues([row], host)).toEqual(["literal"]);
  });

  it("reads the output name before the source, as the query engine's projected row holds it", () => {
    expect(sampledValues([{ host: "projected", ...afterUnwrap }], host)).toEqual(["projected"]);
  });

  it("falls through to the source when the projected column is null, as an unresolved source leaves it", () => {
    expect(sampledValues([{ host: null, ...afterUnwrap }], host)).toEqual(["cycle-0"]);
  });

  it("does not read a value out of a key/value list the server has not unwrapped", () => {
    expect(sampledValues([beforeUnwrap], host)).toEqual([]);
  });
});

describe("sampleFieldValue", () => {
  it("returns the first sampled value", () => {
    expect(sampleFieldValue([afterUnwrap], host)).toEqual({ status: "found", value: "cycle-0" });
  });

  it("asks for a sample when there are no rows", () => {
    expect(sampleFieldValue([], host)).toEqual({ status: "none", message: "Run a sample to preview this field." });
  });

  it("says a key/value list needs an unwrap rule, naming the list and the rest of the path", () => {
    expect(sampleFieldValue([beforeUnwrap], host)).toEqual({
      status: "none",
      message:
        "The sample has no value for host: process.tags is a list of {key, value} entries, so host.name cannot be read from it. Add an unwrap rule for process.tags (as key_values) to the provider options, then run the sample again.",
    });
  });

  it("lists the keys the object does have when the path stops inside it", () => {
    const rows = [{ process: { tags: { "host.arch": "amd64", "os.type": "linux" } } }];
    expect(sampleFieldValue(rows, host)).toEqual({
      status: "none",
      message: "The sample has no value for host: process.tags has no host.name. It has host.arch, os.type.",
    });
  });

  it("says how many keys were left out when the object has many", () => {
    const keys = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`k${index}`, index]));
    expect(sampleFieldValue([{ process: { tags: keys } }], host)).toMatchObject({
      status: "none",
      message: expect.stringContaining("It has k0, k1, k2, k3, k4, k5, k6, k7 and 4 more."),
    });
  });

  it("names the JSON text a field holds, and the json unwrap rule that reads it", () => {
    const rows = [{ process: { tags: '{"host.name":"cycle-0"}' } }];
    expect(sampleFieldValue(rows, host)).toEqual({
      status: "none",
      message:
        "The sample has no value for host: process.tags holds JSON text, so host.name cannot be read from it. Add an unwrap rule for process.tags (as json) to the provider options, then run the sample again.",
    });
  });

  it("names the scalar a path runs into", () => {
    expect(sampleFieldValue([{ process: { tags: 4 } }], host)).toEqual({
      status: "none",
      message: "The sample has no value for host: process.tags is a number, so host.name cannot be read from it.",
    });
  });

  it("says the path matched nothing, counting the sampled rows", () => {
    expect(sampleFieldValue([{ other: 1 }, { other: 2 }], host)).toEqual({
      status: "none",
      message: "The sample has no value for host: the path process.tags.host.name matched nothing in 2 sampled rows.",
    });
  });

  it("says the path matched nothing in the one sampled row", () => {
    expect(sampleFieldValue([{ other: 1 }], { name: "level", type: "string" })).toEqual({
      status: "none",
      message: "The sample has no value for level: the path level matched nothing in 1 sampled row.",
    });
  });

  it("says the field is empty in every row when the path resolves only to empty values", () => {
    expect(sampleFieldValue([{ host: null }, { host: "" }], { name: "host", type: "string" })).toEqual({
      status: "none",
      message: "The sample has no value for host: it is empty in all 2 sampled rows.",
    });
  });

  it("explains the source path rather than the output name when both are set", () => {
    expect(sampleFieldValue([{ host: null, other: 1 }], host)).toMatchObject({
      message: expect.stringContaining("process.tags.host.name"),
    });
  });
});
