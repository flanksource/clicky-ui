import { describe, expect, it } from "vitest";
import { resolveCheckoutImport } from "./resolve.ts";
import { exampleLink } from "./testing-fixtures.ts";

const checkout = (files: string[]) => {
  const probed: string[] = [];
  return { probed, exists: async (path: string) => { probed.push(path); return files.includes(path); } };
};
const resolve = (files: string[], specifier: string, importer = "src/data/Table.tsx") => {
  const fs = checkout(files);
  return resolveCheckoutImport({ link: exampleLink(), importer, specifier, exists: fs.exists });
};

describe("checkout-relative import resolution", () => {
  it.each([
    ["a sibling with an extension", ["src/data/Cell.tsx"], "./Cell.tsx", "src/data/Cell.tsx"],
    ["an extensionless sibling", ["src/data/Cell.tsx"], "./Cell", "src/data/Cell.tsx"],
    ["a parent directory file", ["src/lib/format.ts"], "../lib/format", "src/lib/format.ts"],
    ["a directory index", ["src/data/cells/index.ts"], "./cells", "src/data/cells/index.ts"],
    ["a trailing-slash directory index", ["src/data/cells/index.ts"], "./cells/", "src/data/cells/index.ts"],
    ["the importer's own directory", ["src/data/index.tsx"], ".", "src/data/index.tsx"],
    ["a dotted name that is only a prefix", ["src/data/Table.stories.tsx"], "./Table.stories", "src/data/Table.stories.tsx"],
    ["a json file", ["src/data/rows.json"], "./rows.json", "src/data/rows.json"],
    ["a query suffix", ["src/data/styles.css"], "./styles.css?raw", "src/data/styles.css"],
  ])("resolves %s", async (_name, files, specifier, expected) => {
    expect(await resolve(files, specifier)).toBe(expected);
  });
  it("prefers a file over a directory index and follows the build extension order", async () => {
    expect(await resolve(["src/data/cells.ts", "src/data/cells.tsx", "src/data/cells/index.tsx"], "./cells")).toBe("src/data/cells.tsx");
    expect(await resolve(["src/data/cells.js", "src/data/cells.cjs", "src/data/cells.json"], "./cells")).toBe("src/data/cells.js");
    expect(await resolve(["src/data/cells/index.ts", "src/data/cells/index.js"], "./cells")).toBe("src/data/cells/index.ts");
  });
  it("only probes the exact path when the request has an extension", async () => {
    const fs = checkout(["src/data/cells/index.ts"]);
    await resolveCheckoutImport({ link: exampleLink(), importer: "src/data/Table.tsx", specifier: "./cells", exists: fs.exists });
    expect(fs.probed).not.toContain("src/data/cells");
  });
  it("stops probing at the first candidate that exists", async () => {
    const fs = checkout(["src/data/Cell.tsx", "src/data/Cell.ts"]);
    await resolveCheckoutImport({ link: exampleLink(), importer: "src/data/Table.tsx", specifier: "./Cell", exists: fs.exists });
    expect(fs.probed).toEqual(["src/data/Cell.tsx"]);
  });
  it.each(["../../../outside", "../../../../package", "../../.."])("rejects %s because it escapes the checkout", async (specifier) => {
    await expect(resolve(["package.json", "index.ts"], specifier)).rejects.toThrow(/escapes the checkout/);
  });
  it("names the missing path and the importer", async () => {
    await expect(resolve([], "./Missing")).rejects.toThrow(/src\/data\/Table\.tsx.*\.\/Missing.*missing checkout file src\/data\/Missing/);
  });
  it("tells the developer how to regenerate a missing generated file", async () => {
    const link = exampleLink(); link.build.generated = { "src/icons/index.ts": "pnpm build:icons" };
    await expect(resolveCheckoutImport({ link, importer: "src/data/Table.tsx", specifier: "../icons/index.ts", exists: async () => false })).rejects.toThrow(/pnpm build:icons/);
  });
  it("surfaces a failed probe instead of treating it as a missing file", async () => {
    await expect(resolveCheckoutImport({ link: exampleLink(), importer: "src/a.ts", specifier: "./b", exists: async () => { throw new Error("HTTP 500"); } })).rejects.toThrow("HTTP 500");
  });
});
