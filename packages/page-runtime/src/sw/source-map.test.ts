import { runInThisContext } from "node:vm";
import { afterEach, describe, expect, it } from "vitest";
import { mapRuntimeError, needsSourceMap } from "../frame/source-position.ts";
import type { PageLock, RuntimeError } from "../schema.ts";
import { BASE_PLUGINS, compilePage } from "./compiler.ts";
import { runtimeError, stackLocation } from "./errors.ts";
import { edited, original, originalPosition, readInlineSourceMap, sourceMapOf, withInlineSourceMap } from "./source-map.ts";

const LOCK: PageLock = { lock: 2, packageOrigin: "https://packages.example", page: "report.tsx", versions: { "@acme/ui": "1.0.0" }, map: { imports: { "@acme/ui": "/npm/@acme/ui@1.0.0/index.js" }, scopes: {} }, integrity: { "@acme/ui@1.0.0/index.js": "sha384-test" }, remaps: {}, barrels: { modules: [], barrels: {} } };
const ORIGIN = "http://runtime.test";
const globals = globalThis as unknown as Record<string, unknown>;
afterEach(() => { delete globals.__stubs; delete globals.Page; });

/** Runs a compiled page module as a script named by its served URL, with the runtime shim stubbed, and returns the error rendering it throws. */
function renderError(options: { code: string; url: string }): Error {
  globals.__stubs = { jsxDEV: () => ({}), Fragment: Symbol("fragment") };
  const script = options.code
    .replace(/import \{([^}]*)\} from "[^"]+";/, (_import, names: string) => `const {${names.replaceAll(" as ", ": ")}} = globalThis.__stubs;`)
    .replace(/export default function (\w+)/, "globalThis.Page = function $1");
  // A block keeps each page's `const` stubs out of the shared global scope; it only shifts columns on line 1.
  runInThisContext(`{${script}\n}`, { filename: options.url });
  try { (globals.Page as (props: unknown) => unknown)({ data: {} }); } catch (error) { return error as Error; }
  throw new Error("the page rendered without throwing");
}

const BOOM = [
  "export type Data = { totals?: { count: number } };",
  "",
  "export default function Boom({ data }: { data: Data }) {",
  "  const { totals } = data;",
  '  return <div className="total">{totals.count}</div>;',
  "}",
].join("\n");

describe("source maps for runtime error locations", () => {
  it("maps a render error in a compiled TSX module to its original line and the totals.count column", async () => {
    const url = `${ORIGIN}/src/parts/Boom.tsx?revision=r1`;
    const { code } = await compilePage({ path: "/src/parts/Boom.tsx?revision=r1", code: BOOM, lock: LOCK, sources: ["parts/Boom.tsx"], plugins: BASE_PLUGINS, sourceMap: true });
    const error = renderError({ code, url });
    const compiledError = runtimeError({ error, phase: "render", file: "page.tsx" });
    const mapped = await mapRuntimeError({ error, detail: compiledError, fetchModule: async (requested) => { expect(requested).toBe(url); return code; } });
    const line = BOOM.split("\n")[4]!;
    const start = line.indexOf("totals.count") + 1;
    expect({ compiledColumnIsPastTheSource: compiledError.column! > line.length, file: mapped.file, line: mapped.line, pointsAtExpression: mapped.column! >= start && mapped.column! < start + "totals.count".length, message: mapped.message }).toEqual({
      compiledColumnIsPastTheSource: true, file: "parts/Boom.tsx", line: 5, pointsAtExpression: true, message: compiledError.message,
    });
  });

  it("keeps original line numbers after a multi-line barrel import collapses to one line", async () => {
    const lock: PageLock = { ...LOCK, map: { imports: { "@acme/ui": "/npm/@acme/ui@1.0.0/dist/index.js" }, scopes: {} }, integrity: { "@acme/ui@1.0.0/dist/index.js": "sha384-a", "@acme/ui@1.0.0/dist/table.js": "sha384-b" }, barrels: { modules: ["@acme/ui@1.0.0/dist/table.js"], barrels: { "@acme/ui@1.0.0/dist/index.js": { DataTable: 0 } } } };
    const source = ['import {', "  DataTable,", '} from "@acme/ui";', "", "export default function Page() {", "  const rows = undefined as unknown as string[];", "  return <DataTable rows={rows.length} />;", "}"].join("\n");
    const { code } = await compilePage({ path: "/src/page.tsx", code: source, lock, sources: [], plugins: BASE_PLUGINS, sourceMap: true });
    expect(code).toContain('"/npm/@acme/ui@1.0.0/dist/table.js"');
    const inline = readInlineSourceMap({ text: code, file: "page.tsx" })!;
    const compiledLine = inline.code.split("\n").findIndex((text) => text.includes("rows.length")) + 1;
    const at = originalPosition({ map: inline.map, line: compiledLine, column: inline.code.split("\n")[compiledLine - 1]!.indexOf("rows.length") + 1 })!;
    const expression = source.split("\n")[6]!.indexOf("{rows.length}") + 1;
    expect({ compiledLine, source: at.source, line: at.line, insideExpression: at.column >= expression && at.column < expression + "{rows.length}".length }).toEqual({ compiledLine: 5, source: "page.tsx", line: 7, insideExpression: true });
  });

  it("maps a MDX page's expression to its line in the MDX source", async () => {
    const source = ["# Totals", "", "Count: {missing.count}", ""].join("\n");
    const { code } = await compilePage({ path: "/src/totals.mdx", code: source, lock: { ...LOCK, page: "totals.mdx" }, sources: [], plugins: BASE_PLUGINS, sourceMap: true });
    const error = renderError({ code, url: `${ORIGIN}/src/totals.mdx` });
    const mapped = await mapRuntimeError({ error, detail: runtimeError({ error, phase: "render", file: "totals.md" }), fetchModule: async () => code });
    expect({ file: mapped.file, line: mapped.line, column: mapped.column }).toEqual({ file: "totals.mdx", line: 3, column: source.split("\n")[2]!.indexOf("missing") + 1 });
  });

  it("embeds the original source and covers generated modules, raw imports and JSON without a map", async () => {
    const withMap = await compilePage({ path: "/src/parts/Boom.tsx", code: BOOM, lock: LOCK, sources: [], plugins: BASE_PLUGINS, sourceMap: true });
    const without = await compilePage({ path: "/src/parts/Boom.tsx", code: BOOM, lock: LOCK, sources: [], plugins: BASE_PLUGINS });
    const generated = await Promise.all([["/src/data.json", '{"total":3}'], ["/src/text.txt?raw", "raw"], ["/src/style.css", "a{}"]].map(([path, text]) => compilePage({ path: path!, code: text!, lock: LOCK, sources: [], plugins: BASE_PLUGINS, sourceMap: true })));
    const inline = readInlineSourceMap({ text: withMap.code, file: "parts/Boom.tsx" })!;
    expect({ sources: inline.map.sources, content: inline.map.sourcesContent, unmappedByDefault: without.code.includes("sourceMappingURL"), generated: generated.map((result) => result.code.includes("sourceMappingURL")) }).toEqual({ sources: ["parts/Boom.tsx"], content: [BOOM], unmappedByDefault: false, generated: [false, false, false] });
  });

  it("composes an insertion and a replacement so a position after both maps to its original column", () => {
    const text = "const total = a.count + 1;";
    const inserted = edited({ from: original({ code: text, file: "a.ts" }), edits: [{ start: 0, end: 0, text: "/* generated */ " }] });
    const replaced = edited({ from: inserted, edits: [{ start: inserted.code.indexOf("total"), end: inserted.code.indexOf("total") + "total".length, text: "grandTotal" }] });
    const column = replaced.code.indexOf("count") + 1;
    expect({ code: replaced.code, at: originalPosition({ map: sourceMapOf(replaced), line: 1, column }) }).toEqual({ code: "/* generated */ const grandTotal = a.count + 1;", at: { source: "a.ts", line: 1, column: text.indexOf("count") + 1 } });
  });

  it("round-trips an inline map and rejects a module whose map is not a version 3 map of one source", () => {
    const mapped = edited({ from: original({ code: "export const a = 1;", file: "a.ts" }), edits: [{ start: 7, end: 12, text: "let" }] });
    expect(readInlineSourceMap({ text: withInlineSourceMap(mapped), file: "a.ts" })?.code).toBe(mapped.code);
    const encode = (value: unknown) => `${mapped.code}\n//# sourceMappingURL=data:application/json;base64,${btoa(JSON.stringify(value))}`;
    expect(() => readInlineSourceMap({ text: encode({ version: 3, sources: ["a.ts", "b.ts"], mappings: "" }), file: "a.ts" })).toThrow(/a\.ts: inline source map is not a version 3 map of one source/);
    expect(() => readInlineSourceMap({ text: `${mapped.code}\n//# sourceMappingURL=data:application/json;base64,e3Rv`, file: "a.ts" })).toThrow(/a\.ts: inline source map is not base64 JSON/);
    expect(readInlineSourceMap({ text: mapped.code, file: "a.ts" })).toBeUndefined();
  });
});

describe("mapping runtime errors in the frame", () => {
  const detail: RuntimeError = { phase: "render", file: "parts/Boom.tsx", message: "boom", line: 5, column: 130 };
  const errorAt = (url: string) => Object.assign(new Error("boom"), { stack: `Error: boom\n    at Boom (${url}:5:130)` });

  it("reports the module and the stack's position for stack frames in npm packages and non-page modules, without fetching", async () => {
    const fetchModule = async () => { throw new Error("must not fetch"); };
    for (const url of [`${ORIGIN}/npm/react@18.3.1/index.js`, `${ORIGIN}/src/data.json?module`, `${ORIGIN}/src/note.txt?raw`]) {
      expect({ url, needs: needsSourceMap(errorAt(url)), mapped: await mapRuntimeError({ error: errorAt(url), detail, fetchModule }) }).toEqual({ url, needs: false, mapped: detail });
    }
  });

  it("fails loudly when a served page module carries no source map", async () => {
    const error = errorAt(`${ORIGIN}/src/parts/Boom.tsx`);
    await expect(mapRuntimeError({ error, detail, fetchModule: async () => "export default () => null;" })).rejects.toThrow(/parts\/Boom\.tsx: the served module has no inline source map/);
  });

  it("fails loudly on a malformed map instead of reporting the compiled position", async () => {
    const error = errorAt(`${ORIGIN}/src/parts/Boom.tsx`);
    await expect(mapRuntimeError({ error, detail, fetchModule: async () => "x\n//# sourceMappingURL=data:application/json;base64,e30=" })).rejects.toThrow(/inline source map is not a version 3 map of one source/);
  });

  it("drops the position when the map has no segment for it rather than keeping the compiled one", async () => {
    const mapped = original({ code: "export const a = 1;\n", file: "a.ts" });
    const text = withInlineSourceMap(mapped);
    const result = await mapRuntimeError({ error: errorAt(`${ORIGIN}/src/a.ts`), detail, fetchModule: async () => text });
    expect(result).toEqual({ phase: "render", file: "parts/Boom.tsx", message: "boom" });
  });

  it("reads the frame URL, file and position from a stack, keeping the revision query for the lookup", () => {
    expect(stackLocation(errorAt(`${ORIGIN}/src/parts/Boom.tsx?revision=r1`))).toEqual({ url: `${ORIGIN}/src/parts/Boom.tsx?revision=r1`, file: "parts/Boom.tsx", line: 5, column: 130 });
  });
});
