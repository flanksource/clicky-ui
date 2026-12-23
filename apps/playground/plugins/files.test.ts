// @vitest-environment node
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readJsonStore, writeFileAtomic, writeJsonStore } from "./files";

let dir: string;
beforeEach(() => {
  mkdirSync(".tmp", { recursive: true });
  dir = mkdtempSync(resolve(".tmp/files-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("writeFileAtomic", () => {
  it("replaces the file, creating its folder and leaving no temporary file", () => {
    const file = join(dir, "nested/data.txt");
    writeFileAtomic(file, "first");
    writeFileAtomic(file, "second");
    expect([readFileSync(file, "utf8"), readdirSync(join(dir, "nested"))]).toEqual(["second", ["data.txt"]]);
  });

  it("creates the file with the requested mode", () => {
    const file = join(dir, "secret.bin");
    writeFileAtomic(file, new Uint8Array([1, 2]), { mode: 0o600 });
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it("removes the temporary file when the rename fails", () => {
    mkdirSync(join(dir, "target"));
    writeFileSync(join(dir, "target/keep"), "");
    expect(() => writeFileAtomic(join(dir, "target"), "data")).toThrow();
    expect(readdirSync(dir)).toEqual(["target"]);
  });
});

describe("JSON stores", () => {
  const list = {
    empty: (): string[] => [],
    parse: (value: unknown, file: string) => {
      if (!Array.isArray(value)) throw new Error(`${file}: expected an array`);
      return value as string[];
    },
  };

  it("answers the empty value for a missing file and reads back what was written", () => {
    const file = join(dir, "list.json");
    const before = readJsonStore(file, list);
    writeJsonStore(file, ["a"]);
    expect([before, readJsonStore(file, list), readFileSync(file, "utf8")]).toEqual([[], ["a"], '[\n  "a"\n]\n']);
  });

  it.each([
    ["{not json", /list\.json is not valid JSON/],
    ['{"a":1}', /list\.json: expected an array/],
  ])("rejects %s naming the file", (content, message) => {
    const file = join(dir, "list.json");
    writeFileSync(file, content);
    expect(() => readJsonStore(file, list)).toThrow(message);
  });
});
