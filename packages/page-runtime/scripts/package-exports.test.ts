import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NODE_ENTRIES } from "./node-entries.ts";

type Exports = Record<string, string | { types: string; default: string }>;
const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  exports: Exports;
  publishConfig: { exports: Exports };
};

describe("published exports", () => {
  it("publishes every subpath the workspace exports", () => {
    expect(Object.keys(manifest.publishConfig.exports).sort()).toEqual(Object.keys(manifest.exports).sort());
  });

  it("publishes each Node entry as its compiled module, typed by its source", () => {
    const published = Object.fromEntries(Object.keys(NODE_ENTRIES).map(name => [`./${name}`, manifest.publishConfig.exports[`./${name}`]]));
    const expected = Object.fromEntries(Object.entries(NODE_ENTRIES).map(([name, source]) => [`./${name}`, { types: `./${source}`, default: `./dist/node/${name}.mjs` }]));
    expect(published).toEqual(expected);
  });
});
