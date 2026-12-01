import { compile } from "@mdx-js/mdx";
import { init, parse } from "es-module-lexer";
import rehypeRaw from "rehype-raw";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import { remarkAlert } from "remark-github-blockquote-alert";
import type { PageLock } from "../schema.ts";
import { compileMdx, compileSource, DEV_SHIM_URL, type MdxPlugins } from "./compile.ts";
import { CANONICAL_CANDIDATES, nodeEnvEdits, specifierKind, stylesheetModule, transformModule } from "./module-transform.ts";
import type { Edit } from "./edits.ts";
import { edited, fromInlineSourceMap, original, withInlineSourceMap, type Mapped } from "./source-map.ts";
import { resolveSpecifier } from "./composition.ts";
import { RuntimeFailure } from "./errors.ts";
import { sourceCandidates } from "./candidates.ts";
import type { WorkerActivity } from "../activity-schema.ts";
import { RUNTIME_MODULES } from "./runtime-module.ts";

export type CompilerOptions = { path: string; code: string; lock: PageLock; sources: string[]; plugins: MdxPlugins; remark?: unknown[]; activity?: WorkerActivity; transpile?: (compile: () => Promise<string>) => Promise<string>;
  /** Append an inline source map to a compiled page module, so devtools and runtime errors point at the author's source. */
  sourceMap?: boolean };
export const BASE_PLUGINS: MdxPlugins = { remarkFrontmatter, remarkGfm, remarkAlert, rehypeRaw };
export const moduleUrl = (url: string): string => {
  const parsed = new URL(url, "https://runtime.invalid");
  return `${parsed.pathname}${parsed.search}`;
};

// The URL a module is imported by: the page and link context the worker added from the requesting client are removed.
export const requestModuleUrl = (url: URL): string => {
  const module = new URL(url);
  module.searchParams.delete("page"); module.searchParams.delete("link-context");
  return `${module.pathname}${module.search}`;
};

function canonical(specifier: string, options: { path: string; lock: PageLock; sources: ReadonlySet<string>; line: number }): string {
  const kind = specifierKind(specifier);
  let target = kind === "bare" ? resolveSpecifier(options.lock.map, specifier, options.path) : new URL(specifier, `https://runtime.invalid${options.path}`).pathname;
  if (kind === "builtin" || kind === "url" || !target) throw new RuntimeFailure({ phase: "link", file: options.path, line: options.line, message: `${options.path}:${options.line}: import ${specifier} is outside the library set; allowed packages: ${Object.keys(options.lock.versions).join(", ")}` });
  const parsed = new URL(target, "https://runtime.invalid");
  const source = parsed.pathname.startsWith("/src/");
  const converted = parsed.pathname.startsWith("/esm/");
  const prefix = source ? "/src/" : converted ? "/esm/" : "/npm/";
  if (parsed.pathname === DEV_SHIM_URL || Object.hasOwn(RUNTIME_MODULES, parsed.pathname)) return target;
  if (!parsed.pathname.startsWith(prefix)) throw new Error(`${options.path}: unsupported module URL ${target}`);
  const relative = parsed.pathname.slice(prefix.length);
  const candidates = source ? ["", ".tsx", ".ts", ".jsx", ".js", ".mdx", ".md", "/index.tsx", "/index.ts", "/index.jsx", "/index.js"] : CANONICAL_CANDIDATES;
  const found = candidates.map((suffix) => `${relative}${suffix}`).find((file) => source
    ? options.sources.has(file)
    : Object.hasOwn(options.lock.integrity, converted ? `esm/${file}` : file) || (!converted && options.lock.remaps[file] !== undefined));
  if (!found) throw new RuntimeFailure({ phase: "link", file: options.path, line: options.line, message: `${options.path}:${options.line}: cannot resolve ${specifier} to a canonical file` });
  target = `${prefix}${source || converted ? found : options.lock.remaps[found] ?? found}`;
  const query = new URL(specifier, "https://runtime.invalid").searchParams;
  if (query.has("raw")) target += "?raw";
  else if (query.has("url")) target += "?url";
  else if (/\.(css|json)$/.test(found)) target += "?module";
  return target;
}

type LinkOptions = { path: string; lock: PageLock; sources: string[]; activity?: WorkerActivity };

/** Links a module's imports to the runtime's canonical URLs, recording each rewrite so the result still maps back to `source`. */
export async function linkImports(options: LinkOptions & { source: Mapped }): Promise<Mapped> {
  const started = performance.now();
  try {
    await init();
    const barrels = options.path.startsWith("/esm/") ? null : options.lock.barrels;
    let linked = edited({ from: options.source, edits: transformModule(options.source.code, { url: options.path, known: (p) => Object.hasOwn(options.lock.integrity, p), resolveBare: (s, r) => resolveSpecifier(options.lock.map, s, r), barrels }).edits });
    const [imports] = parse(linked.code);
    const revision = new URL(options.path, "https://runtime.invalid").searchParams.get("revision");
    const sources = new Set(options.sources);
    const edits: Edit[] = [];
    for (const item of imports) {
      if (item.type === "import-meta") continue;
      const line = linked.code.slice(0, item.start).split("\n").length;
      if (item.specifier === undefined) throw new RuntimeFailure({ phase: "link", file: options.path, line, message: `${options.path}: dynamic imports must name a literal module` });
      const target = canonical(item.specifier, { ...options, sources, line });
      const quoted = /^['"`]/.test(linked.code.slice(item.start, item.end));
      const revised = new URL(target, "https://runtime.invalid");
      if (revision && (revised.pathname.startsWith("/src/") || (revised.pathname.endsWith(".css") && revised.searchParams.has("module")))) revised.searchParams.set("revision", revision);
      const text = moduleUrl(revised.href);
      edits.push({ start: item.start, end: item.end, text: quoted ? JSON.stringify(text) : text });
    }
    linked = edited({ from: linked, edits });
    return edited({ from: linked, edits: nodeEnvEdits(linked.code) });
  } finally { if (options.activity) options.activity.rewriteMs += performance.now() - started; }
}

export async function rewriteImports(options: LinkOptions & { code: string }): Promise<string> {
  return (await linkImports({ ...options, source: original({ code: options.code, file: options.path }) })).code;
}

export async function compilePage(options: CompilerOptions): Promise<{ code: string; candidates: string[] }> {
  const url = new URL(options.path, "https://runtime.invalid");
  const extension = url.pathname.slice(url.pathname.lastIndexOf("."));
  const file = url.pathname.startsWith("/src/") ? url.pathname.slice("/src/".length) : url.pathname;
  const generated = (code: string) => original({ code, file });
  let source: Mapped;
  /** Whether the module is the author's own code (not a generated wrapper), so its runtime positions map to a source file. */
  let authored = false;
  if (url.searchParams.has("raw")) source = generated(`export default ${JSON.stringify(options.code)};`);
  else if (url.searchParams.has("url")) source = generated(`export default ${JSON.stringify(moduleUrl(url.pathname))};`);
  else if (extension === ".json") source = generated(`export default ${JSON.stringify(JSON.parse(options.code))};`);
  else if (extension === ".css") { const stylesheet = new URL(url); stylesheet.searchParams.delete("module"); source = generated(stylesheetModule(options.code, moduleUrl(stylesheet.href))); }
  else if ([".ts", ".tsx", ".jsx", ".mdx", ".md"].includes(extension)) {
    const started = performance.now();
    const input = { path: file, extension, code: options.code };
    const transpile = () => options.remark && /^\.mdx?$/.test(extension)
      ? compileMdx(input, compile, options.plugins, options.remark)
      : compileSource(input, { compile, plugins: options.plugins });
    try {
      source = options.transpile
        ? fromInlineSourceMap({ text: await options.transpile(async () => withInlineSourceMap(await transpile())), file, original: options.code })
        : await transpile();
    } finally { if (options.activity) options.activity.compileMs += performance.now() - started; }
    authored = true;
  } else if ([".js", ".mjs"].includes(extension)) { source = generated(options.code); authored = true; }
  else throw new Error(`${options.path}: unsupported source extension ${extension}`);
  const linked = await linkImports({ path: options.path, lock: options.lock, sources: options.sources, source, ...(options.activity ? { activity: options.activity } : {}) });
  return { code: options.sourceMap === true && authored ? withInlineSourceMap(linked) : linked.code, candidates: sourceCandidates({ path: url.pathname, code: options.code }) };
}
