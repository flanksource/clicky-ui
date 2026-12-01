import { init, parse as lex } from "es-module-lexer";
import { transform, type Transform } from "sucrase";
import { nodeEnvEdits } from "./module-transform.ts";
import { insertSourceMarkers } from "./markers.ts";
import { compositeSourceEdits } from "./compiler-columns.ts";
import { compiled, edited, MdxSourceMapGenerator, original, type Mapped, type SourceMap } from "./source-map.ts";
import { sourceHash } from "./source-hash.ts";
import type { CommonJsSource } from "../link/types.ts";

// The service worker's page compiler: Sucrase for TS, TSX and JSX; the MDX compiler for MDX. Both run in the worker
// and in Node unchanged.

/** Where page modules import the development JSX runtime from: a shim that marks host elements. */
export const DEV_SHIM_URL = "/__runtime/jsx-dev-runtime.js";
export const COMPILER_REVISION = "editable-boundaries-live-v4-stylesheet-order";

/**
 * Adds `data-source` to host elements from jsxDEV's source argument. MDX's development output passes a full
 * `{fileName, lineNumber, columnNumber}`; TS, TSX and JSX modules already carry the attribute (see markers.ts).
 */
export const DEV_SHIM = [
  'import { jsxDEV as base } from "react/jsx-dev-runtime";',
  'import { editableElement } from "/__runtime/editing.js";',
  'export { Fragment } from "react/jsx-dev-runtime";',
  "export function jsxDEV(type, props, key, isStatic, source, self) {",
  '  if (typeof type === "string" && source && source.columnNumber !== undefined && !(props && "data-source" in props)) {',
  '    props = { ...props, "data-source": `${source.fileName}:${source.lineNumber}:${source.columnNumber}` };',
  "  }",
  "  return editableElement(base(type, props, key, isStatic, source, self));",
  "}",
  "",
].join("\n");

/** The MDX plugins every page compiles with, in facet's build order (the reference and the worker load their own copies). */
export type MdxPlugins = { remarkFrontmatter: unknown; remarkGfm: unknown; remarkAlert: unknown; rehypeRaw: unknown };

/** `remark` appends library-declared plugins, as `[plugin, options]` pairs, after the base set; only exports pass them. */
export function mdxOptions(plugins: MdxPlugins, remark: unknown[] = []): { remarkPlugins: unknown[]; rehypePlugins: unknown[] } {
  return {
    remarkPlugins: [plugins.remarkFrontmatter, plugins.remarkGfm, [plugins.remarkAlert, { tagName: "blockquote" }], ...remark],
    rehypePlugins: [[plugins.rehypeRaw, { passThrough: ["mdxFlowExpression", "mdxJsxFlowElement", "mdxJsxTextElement", "mdxTextExpression", "mdxjsEsm"] }]],
  };
}

export type MdxCompile = (file: { value: string; path: string }, options: Record<string, unknown>) => Promise<{ toString(): string; map?: { sources: string[]; names: string[]; mappings: string } | null | undefined }>;

export type PageSourceInput = { path: string; extension: string; code: string; sourcePath?: string; commonjs?: CommonJsSource };

export function compileCommonJsSource(options: { path: string; code: string; conversion: CommonJsSource }): string {
  if (sourceHash(options.code) !== options.conversion.hash) throw new Error(`${options.path}: CommonJS source changed; rebuild its runtime conversion and named-export metadata`);
  if (!options.conversion.target.startsWith("/link/") && !options.conversion.target.startsWith("/src/")) throw new Error(`${options.path}: CommonJS conversion requires a declared source module URL`);
  return `export { default } from ${JSON.stringify(options.conversion.target)};\nexport * from ${JSON.stringify(options.conversion.target)};\n`;
}

/** Compiles one TS, TSX or JSX module with source markers and React's development runtime. */
export function compileScript({ path, extension, code, sourcePath = path }: PageSourceInput): Mapped {
  const typescript = extension === ".ts" || extension === ".tsx";
  const jsx = extension !== ".ts";
  const marked = jsx ? insertSourceMarkers(code, sourcePath, typescript) : undefined;
  const source = original({ code, file: sourcePath });
  const withMarkers = edited({ from: source, edits: marked?.edits ?? [] });
  const transforms: Transform[] = [...(typescript ? (["typescript"] as const) : []), ...(jsx ? (["jsx"] as const) : [])];
  const { code: transpiled, sourceMap } = transform(withMarkers.code, {
    transforms,
    jsxRuntime: "automatic",
    filePath: sourcePath,
    disableESTransforms: true,
    sourceMapOptions: { compiledFilename: sourcePath },
  });
  if (!sourceMap) throw new Error(`${sourcePath}: Sucrase returned no source map`);
  const sucrase = compiled({ from: withMarkers, code: transpiled, map: sourceMap as SourceMap });
  const composite = marked ? edited({ from: sucrase, edits: compositeSourceEdits({ code: transpiled, sourceProperty: marked.sourceProperty }) }) : sucrase;
  return edited({ from: composite, edits: nodeEnvEdits(composite.code) });
}

/** Points a module's `react/jsx-dev-runtime` imports at the marker shim. */
export async function useDevShim(source: Mapped): Promise<Mapped> {
  await init();
  const [imports] = lex(source.code);
  return edited({ from: source, edits: imports.filter((item) => item.specifier === "react/jsx-dev-runtime").map((item) => ({ start: item.start, end: item.end, text: DEV_SHIM_URL })) });
}

/** Compiles an MDX page with the base plugins (plus `remark`, for exports) and routes jsxDEV calls through the marker shim. */
export async function compileMdx({ path, code, sourcePath = path }: PageSourceInput, compile: MdxCompile, plugins: MdxPlugins, remark: unknown[] = []): Promise<Mapped> {
  const output = await compile({ value: code, path: sourcePath }, { ...mdxOptions(plugins, remark), development: true, SourceMapGenerator: MdxSourceMapGenerator });
  if (!output.map) throw new Error(`${sourcePath}: the MDX compiler returned no source map`);
  const { sources, names, mappings } = output.map;
  const mdx = compiled({ from: original({ code, file: sourcePath }), code: String(output), map: { version: 3, sources, names, mappings } });
  return useDevShim(edited({ from: mdx, edits: nodeEnvEdits(mdx.code) }));
}

/** The compiler's entry: TS, TSX, JSX and MDX page sources to ESM. */
export async function compileSource(input: PageSourceInput, mdx: { compile: MdxCompile; plugins: MdxPlugins }): Promise<Mapped> {
  if (input.commonjs) return original({ code: compileCommonJsSource({ path: input.path, code: input.code, conversion: input.commonjs }), file: input.sourcePath ?? input.path });
  if (input.extension === ".mdx" || input.extension === ".md") return compileMdx(input, mdx.compile, mdx.plugins);
  if ([".ts", ".tsx", ".jsx"].includes(input.extension)) return useDevShim(compileScript(input));
  throw new Error(`${input.path}: the compiler takes .ts, .tsx, .jsx, .md and .mdx sources, not ${input.extension}`);
}
