import { compile } from "@mdx-js/mdx";
import { init, parse } from "es-module-lexer";
import type { StoredLink } from "../link/types.ts";
import { linkUrl } from "../link/validation.ts";
import { resolveCheckoutImport } from "../link/resolve.ts";
import { mountLinkTarget } from "../link/overrides.ts";
import { compileSource, compileCommonJsSource, DEV_SHIM_URL, type MdxPlugins } from "./compile.ts";
import { BASE_PACKAGES, packageName, resolveSpecifier } from "./composition.ts";
import { CANONICAL_CANDIDATES, defineNodeEnv, parseClause, stylesheetModule } from "./module-transform.ts";
import { moduleUrl } from "./compiler.ts";
import { pageSourceModule, pageSourcePath, validatePageSourceLinks, type PageSourceLock } from "../link/page-sources.ts";
import type { LinkActivity } from "./link-activity.ts";
import { RUNTIME_MODULES } from "./runtime-module.ts";

/** Reads a checkout file through the link's transport; resolves false only when the file does not exist. */
export type CheckoutProbe = (link: StoredLink, path: string) => Promise<boolean>;
/** Where a name imported through a checkout barrel is defined; null when the barrel cannot say. */
export type CheckoutBarrel = (settings: { link: StoredLink; path: string; name: string }) => Promise<{ path: string; name: string } | null>;
type Context = { path: string; lock: PageSourceLock; links: StoredLink[]; sources: string[]; revision?: string; exists?: CheckoutProbe; barrel?: CheckoutBarrel };
type ResolutionContext = Omit<Context, "sources"> & { sources: ReadonlySet<string> };
const SOURCE_SUFFIXES = ["", ".tsx", ".ts", ".jsx", ".js", ".mdx", ".md", "/index.tsx", "/index.ts", "/index.js"];

function checkoutPath(owner: StoredLink | undefined, path: string): string | undefined {
  if (!owner) return undefined;
  const prefix = `/link/${owner.id}/`;
  if (!path.startsWith(prefix)) return undefined;
  try { return decodeURIComponent(path.slice(prefix.length)); }
  catch (cause) { throw new Error(`Malformed checkout module URL: ${path}`, { cause }); }
}

/** Files the checkout's runtime fragment names (its dist, converted CommonJS, bundled dependencies) are build output, not source. */
export function isFragmentFile(link: StoredLink, path: string): boolean {
  return link.build.fragment.integrity[`${link.build.library}@${link.build.version}/${path}`] !== undefined;
}

async function resolveLinked(specifier: string, options: ResolutionContext): Promise<string> {
  const owner = options.links.find((link) => options.path.startsWith(`/link/${link.id}/`));
  const path = checkoutPath(owner, options.path);
  const replacement = options.links.find(link => link.build.library === packageName(specifier));
  if (replacement && !Object.hasOwn(replacement.build.entries, specifier)) throw new Error(`${replacement.build.library}: local checkout does not expose ${specifier}; add it to the link entries and re-run buildLinkRuntime`);
  let resolvedInCheckout = false;
  let target: string | null;
  if (replacement) target = linkUrl(replacement.id, replacement.build.entries[specifier]!);
  else if (BASE_PACKAGES.includes(packageName(specifier))) target = resolveSpecifier({ imports: options.lock.map.imports, scopes: {} }, specifier, options.path);
  else if (owner && path && specifier.startsWith(".")) {
    if (!options.exists) throw new Error(`${options.path}: resolving ${specifier} needs a checkout reader`);
    const exists = options.exists;
    target = linkUrl(owner.id, await resolveCheckoutImport({ link: owner, importer: path, specifier, exists: (candidate) => exists(owner, candidate) }));
    resolvedInCheckout = true;
  } else if (owner && path && !specifier.startsWith("/") && !isFragmentFile(owner, path)) {
    // The checkout's fragment scopes name its dist tree, so a source module resolves as the file it was built from.
    target = resolveSpecifier(options.lock.map, specifier, `/link/${owner.id}/dist/${path.replace(/^src\//, "").replace(/\.tsx?$/, ".js")}`);
    if (!target) throw new Error(`${owner.build.library}: ${path}: ${specifier} is missing from the checkout runtime fragment; add the dependency to the checkout and re-run buildLinkRuntime`);
  } else target = specifier.startsWith(".") || specifier.startsWith("/") ? new URL(specifier, `https://runtime.invalid${options.path}`).pathname : resolveSpecifier(options.lock.map, specifier, options.path);
  if (!target || /^(?:node:|https?:|data:|blob:)/.test(target)) throw new Error(`${options.path}: import ${specifier} is outside the library set; allowed packages: ${Object.keys(options.lock.versions).join(", ")}`);
  if (target.startsWith("/src/") && options.lock.pageSources) target = pageSourceModule({ page: decodeURIComponent(target.slice(5)), roots: options.lock.pageSources }) ?? target;
  if (target === DEV_SHIM_URL || Object.hasOwn(RUNTIME_MODULES, target)) return target;
  const parsed = new URL(target, "https://runtime.invalid");
  const linked = options.links.find((link) => parsed.pathname.startsWith(`/link/${link.id}/`));
  const prefix = linked ? `/link/${linked.id}/` : parsed.pathname.startsWith("/src/") ? "/src/" : "/npm/";
  if (!parsed.pathname.startsWith(prefix)) throw new Error(`${options.path}: unsupported module URL ${target}`);
  const relative = decodeURIComponent(parsed.pathname.slice(prefix.length));
  // A checkout target is a file the worker already probed, an entry, or a built file the checkout's fragment lists;
  // any other checkout path is requested as named and fails loudly when the checkout lacks it.
  const known = (candidate: string) => {
    if (linked) return Object.hasOwn(linked.build.generated, candidate) || isFragmentFile(linked, candidate);
    if (prefix === "/src/") return options.sources.has(candidate);
    return Object.hasOwn(options.lock.integrity, candidate) || options.lock.remaps[candidate] !== undefined;
  };
  const found = resolvedInCheckout ? relative : (prefix === "/npm/" ? CANONICAL_CANDIDATES : SOURCE_SUFFIXES).map((suffix) => relative + suffix).find(known) ?? (linked ? relative : undefined);
  if (!found) throw new Error(`${options.path}: cannot resolve ${specifier}; ${prefix === "/src/" ? "no such file among the page sources" : "it is not in the page's package set"}`);
  target = linked ? linkUrl(linked.id, found) : `${prefix}${prefix === "/npm/" ? options.lock.remaps[found] ?? found : found}`;
  if (target.startsWith("/npm/")) for (const link of options.links) target = mountLinkTarget(link, target);
  const query = new URL(specifier, "https://runtime.invalid").searchParams;
  if (query.has("raw")) target += "?raw";
  else if (query.has("url")) target += "?url";
  else if (/\.(css|json)$/.test(found)) target += "?module";
  const revised = new URL(target, "https://runtime.invalid");
  if (options.revision && revised.pathname.startsWith("/src/")) revised.searchParams.set("revision", options.revision);
  return moduleUrl(revised.href);
}

export async function rewriteLinkImports(input: Context & { code: string }): Promise<string> {
  const options = { ...input, sources: new Set(input.sources) };
  await init();
  let output = options.code;
  const items = parse(options.code)[0].filter((item) => item.type !== "import-meta");
  const targets = await Promise.all(items.map((item) => {
    if (!item.specifier) throw new Error(`${options.path}: dynamic imports must name a literal module`);
    return resolveLinked(item.specifier, options);
  }));
  for (const [index, item] of [...items.entries()].reverse()) {
    const target = targets[index]!;
    const key = new URL(target, "https://runtime.invalid").pathname;
    const entries = options.lock.barrels.barrels[key] ?? options.lock.barrels.barrels[key.replace(/^\/npm\//, "")];
    const head = item.type === "static" ? /^import\s+([\s\S]+?)\s+from\s*$/.exec(options.code.slice(item.importStart, item.start - 1)) : null;
    const clause = head ? parseClause(head[1] ?? "") : null;
    const named = clause && !clause.namespace ? clause.bindings : undefined;
    const imports = (flat: Array<{ url: string; name: string; local: string }>) => flat.map(({ url, name, local }) => `import { ${name}${name === local ? "" : ` as ${local}`} } from ${JSON.stringify(url)};`);
    const published = entries && named?.every((binding) => entries[binding.imported] !== undefined) ? await Promise.all(named.map(async (binding) => {
      const entry = entries[binding.imported]!;
      const [position, name] = typeof entry === "number" ? [entry, binding.imported] : entry;
      const location = options.lock.barrels.modules[position];
      if (!location) throw new Error(`Missing barrel module ${position}`);
      return { url: await resolveLinked(location.startsWith("/") ? location : `/npm/${location}`, options), name, local: binding.local };
    })) : undefined;
    const statements = published ? imports(published) : named && options.barrel ? await flattenCheckoutBarrel({ target, bindings: named, options }) : undefined;
    if (statements) {
      const end = options.code[item.importEnd] === ";" ? item.importEnd + 1 : item.importEnd;
      output = `${output.slice(0, item.importStart)}${statements.join(" ")}${output.slice(end)}`;
    } else {
      const quoted = /^["'`]/.test(options.code.slice(item.start, item.end));
      output = `${output.slice(0, item.start)}${quoted ? JSON.stringify(target) : target}${output.slice(item.end)}`;
    }
  }
  return defineNodeEnv(output).code;
}

/** CommonJS needs the link build's converter; one that appeared after the build has no conversion to serve. */
async function assertEsmSource(options: { link: StoredLink; path: string; code: string }): Promise<void> {
  await init();
  const commonJsSyntax = /\brequire\s*\(|\bmodule\.exports\b|\bexports\.[\w$]+\s*=|\bexports\[/.test(options.code);
  if (commonJsSyntax && !parse(options.code)[3]) throw new Error(`${options.link.build.library}: ${options.path} is CommonJS but has no conversion in the link build; re-run buildLinkRuntime`);
}

/**
 * Replaces an import through a barrel in checkout source with imports of the modules that define each name, or
 * returns undefined when the target is no checkout source barrel or any name cannot be placed.
 */
async function flattenCheckoutBarrel(settings: { target: string; bindings: Array<{ imported: string; local: string }>; options: ResolutionContext }): Promise<string[] | undefined> {
  const { target, bindings, options } = settings;
  const url = new URL(target, "https://runtime.invalid");
  const link = options.links.find((candidate) => url.pathname.startsWith(`/link/${candidate.id}/`));
  const path = checkoutPath(link, url.pathname);
  if (!link || path === undefined || url.search !== "" || isFragmentFile(link, path) || !options.barrel) return undefined;
  const locations = await Promise.all(bindings.map((binding) => options.barrel!({ link, path, name: binding.imported })));
  if (locations.some((location) => !location || location.path === path)) return undefined;
  return await Promise.all(bindings.map(async (binding, index) => {
    const { path: defined, name } = locations[index]!;
    const flat = await resolveLinked(linkUrl(link.id, defined), options);
    return `import { ${name}${name === binding.local ? "" : ` as ${binding.local}`} } from ${JSON.stringify(flat)};`;
  }));
}

type LinkCompileOptions = Context & { code: string; query: URLSearchParams; plugins: MdxPlugins; metrics?: LinkActivity };

export async function compileLinkModule(options: LinkCompileOptions): Promise<string> {
  const compiled = await compileLinkSource(options);
  const revision = options.query.get("revision");
  return compiled.imports ? await rewriteLinkModule({ ...options, ...(revision ? { revision } : {}), code: compiled.code }) : compiled.code;
}

export async function rewriteLinkModule(options: Context & { code: string; metrics?: LinkActivity }): Promise<string> {
  const start = performance.now();
  try { return await rewriteLinkImports(options); }
  finally { if (options.metrics) options.metrics.rewriteMs += performance.now() - start; }
}

/**
 * Compiles a linked module up to, but not including, the rewrite of its imports. For a library module the
 * result does not depend on the page, so it can be cached for every page; `imports` says whether the
 * result still needs rewriteLinkModule.
 */
export async function compileLinkSource(options: LinkCompileOptions): Promise<{ code: string; imports: boolean }> {
  validatePageSourceLinks(options);
  const sourcePath = pageSourcePath({ path: options.path, roots: options.lock.pageSources ?? [] });
  const extension = options.path.slice(options.path.lastIndexOf("."));
  if (options.query.has("raw")) return { code: `export default ${JSON.stringify(options.code)};`, imports: false };
  if (options.query.has("url")) return { code: `export default ${JSON.stringify(moduleUrl(options.path))};`, imports: false };
  if (extension === ".json") return { code: `export default ${JSON.stringify(JSON.parse(options.code))};`, imports: false };
  if (extension === ".css") {
    const stylesheet = new URL(options.path, "https://runtime.invalid");
    const revision = options.query.get("revision");
    if (revision) stylesheet.searchParams.set("revision", revision);
    return { code: stylesheetModule(options.code, moduleUrl(stylesheet.href)), imports: false };
  }
  const owner = options.links.find((link) => options.path.startsWith(`/link/${link.id}/`));
  const source = checkoutPath(owner, options.path);
  const commonjs = source === undefined ? undefined : owner?.build.commonjs?.[source];
  const checkoutSource = owner !== undefined && source !== undefined && !isFragmentFile(owner, source);
  if (checkoutSource && !commonjs && /\.c?js$/.test(extension)) await assertEsmSource({ link: owner, path: source, code: options.code });
  let code = options.code;
  if (commonjs || [".ts", ".tsx", ".jsx", ".mdx", ".md"].includes(extension)) {
    const start = performance.now();
    if (options.metrics) options.metrics.source = "compiled";
    try {
      code = commonjs ? compileCommonJsSource({ path: options.path, code, conversion: { ...commonjs, target: linkUrl(owner!.id, commonjs.target) } }) : (await compileSource({ path: options.path, extension, code, ...(sourcePath ? { sourcePath } : {}) }, { compile, plugins: options.plugins })).code;
    } finally { if (options.metrics) options.metrics.compileMs += performance.now() - start; }
  }
  if (owner && checkoutSource && !commonjs) code = Object.entries(owner.build.defines).map(([name, value]) => `const ${name} = ${JSON.stringify(value)};`).join("\n") + "\n" + code;
  return { code, imports: true };
}
