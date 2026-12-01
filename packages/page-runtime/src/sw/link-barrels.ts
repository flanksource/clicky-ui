import { init, parse } from "es-module-lexer";
import { transform } from "sucrase";
import type { StoredLink } from "../link/types.ts";
import { MissingLinkFileError } from "../link/validation.ts";
import { resolveCheckoutImport } from "../link/resolve.ts";
import { sideEffectsRule } from "./barrels.ts";
import type { CheckoutProbe } from "./link-compiler.ts";

/**
 * Flattens re-export modules ("barrels") in checkout source from the live files, so an import through a barrel
 * loads only the modules that define the names it uses. This is the lazy counterpart of the barrel index the
 * link build used to precompute from the import graph: it follows a name through forwarding modules the way that
 * index did (a hop goes through a module only when the package's `sideEffects` and the module's own imports let a
 * bundler skip it), but reads only the modules the name passes through.
 *
 * A file with no forwarding export statement is a leaf. It is lexed only when a name must be checked against it
 * (a star re-export); otherwise a name asked of a leaf is its own.
 */
type Forward = { from?: string; name: string };
type Lexed = { exports: Map<string, Forward>; stars: string[]; sideEffectImports: string[] };
type Source = { code: string; forwarding: boolean; lexed?: Lexed };
export type BarrelLocation = { path: string; name: string };

const SCRIPT = /\.(?:tsx?|jsx?|mjs)$/;
const FORWARDING = /\bexport\s*(?:type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\b/;

async function lex(path: string, code: string): Promise<Lexed> {
  await init();
  const typescript = /\.tsx?$/.test(path);
  const javascript = typescript || path.endsWith(".jsx") ? transform(code, { transforms: [...(typescript ? ["typescript" as const] : []), "jsx"], jsxRuntime: "automatic", disableESTransforms: true }).code : code;
  const [imports, exports] = parse(javascript);
  const table = new Map<string, Forward>();
  const stars: string[] = [];
  for (const entry of exports) {
    if (entry.typeOnly) continue;
    if (entry.type === "reexport-all") stars.push(entry.from);
    else if (entry.type === "reexport") table.set(entry.name, { from: entry.from, name: entry.importName ?? "*" });
    else table.set(entry.name, { name: entry.localName ?? "default" });
  }
  const sideEffectImports = imports.flatMap((item) => item.type === "static" && item.specifier && /^import\s*["'`]/.test(javascript.slice(item.importStart, item.start)) ? [item.specifier] : []);
  return { exports: table, stars, sideEffectImports };
}

export function createCheckoutBarrels(options: {
  read(link: StoredLink, path: string): Promise<Uint8Array>;
  exists: CheckoutProbe;
  /** Registers a file the worker read without serving it, so the host watches it. */
  watch(link: StoredLink, path: string, bytes: Uint8Array): Promise<void>;
}) {
  const sources = new Map<string, Map<string, Promise<Source | null>>>();
  const rules = new WeakMap<StoredLink, (path: string) => boolean>();
  // The files whose contents decided where a name was placed; changing any other file cannot change a placement.
  const lexedPaths = new Map<string, Set<string>>();

  function sourceOf(link: StoredLink, path: string): Promise<Source | null> {
    let files = sources.get(link.id);
    if (!files) { files = new Map(); sources.set(link.id, files); }
    let source = files.get(path);
    if (!source) {
      source = (async () => {
        if (!SCRIPT.test(path)) return null;
        let bytes: Uint8Array;
        try { bytes = await options.read(link, path); } catch (error) {
          // The request for the missing module itself fails with its path; a barrel just cannot flatten through it.
          if (error instanceof MissingLinkFileError) return null;
          throw error;
        }
        await options.watch(link, path, bytes);
        const code = new TextDecoder().decode(bytes);
        return { code, forwarding: FORWARDING.test(code) };
      })();
      files.set(path, source);
      void source.catch(() => files.delete(path));
    }
    return source;
  }

  async function lexedOf(link: StoredLink, path: string, source: Source): Promise<Lexed> {
    const paths = lexedPaths.get(link.id) ?? new Set<string>(); lexedPaths.set(link.id, paths); paths.add(path);
    source.lexed ??= await lex(path, source.code);
    return source.lexed;
  }

  const skippable = (link: StoredLink, path: string, lexed: Lexed): boolean => {
    let rule = rules.get(link);
    if (!rule) { rule = sideEffectsRule(link.build.package?.sideEffects, link.build.library); rules.set(link, rule); }
    return rule(path) && lexed.sideEffectImports.length === 0;
  };

  async function resolve(link: StoredLink, importer: string, specifier: string): Promise<string | null> {
    if (!specifier.startsWith(".")) return null;
    try { return await resolveCheckoutImport({ link, importer, specifier, exists: (candidate) => options.exists(link, candidate) }); } catch (error) {
      if (error instanceof MissingLinkFileError) return null;
      throw error;
    }
  }

  /** `defined` asks the module to prove it has `name` (a star re-export target); otherwise a leaf's name is its own. */
  async function locate(link: StoredLink, path: string, name: string, active: Set<string>, defined: boolean): Promise<BarrelLocation | null> {
    const key = `${path}#${name}`;
    if (active.has(key)) return null;
    active.add(key);
    try {
      const source = await sourceOf(link, path);
      if (!source) return null;
      const here = { path, name };
      if (!source.forwarding && !defined) return here;
      const lexed = await lexedOf(link, path, source);
      const forward = lexed.exports.get(name);
      if (forward) {
        if (forward.from === undefined || forward.name === "*" || !skippable(link, path, lexed)) return here;
        const target = await resolve(link, path, forward.from);
        return (target && await locate(link, target, forward.name, active, false)) || here;
      }
      if (name === "default" || lexed.stars.length === 0) return null;
      const locations = await Promise.all(lexed.stars.map(async star => {
        const branch = new Set(active);
        const target = await resolve(link, path, star);
        if (!target || !(await sourceOf(link, target))) return undefined;
        return locate(link, target, name, branch, true);
      }));
      if (locations.includes(undefined)) return here;
      const found = new Map<string, BarrelLocation>();
      for (const location of locations) if (location) found.set(`${location.path}#${location.name}`, location);
      if (found.size > 1) return here;
      const [only] = found.values();
      if (!only) return null;
      return skippable(link, path, lexed) ? only : here;
    } finally { active.delete(key); }
  }

  return {
    /** Where `name` is defined once the barrel at `path` is skipped, or null when the barrel cannot say. */
    locate: (settings: { link: StoredLink; path: string; name: string }) => locate(settings.link, settings.path, settings.name, new Set(), false),
    /**
     * Forgets what was read of the given checkout files (all of the link's when none are named). Returns whether
     * a forgotten file had decided a placement, so outputs that used one are stale.
     */
    forget(id: string, paths?: string[]): boolean {
      const decided = lexedPaths.get(id);
      const affected = !paths || paths.some((path) => decided?.has(path));
      if (!paths) { sources.delete(id); lexedPaths.delete(id); return true; }
      for (const path of paths) { sources.get(id)?.delete(path); decided?.delete(path); }
      return affected;
    },
  };
}
