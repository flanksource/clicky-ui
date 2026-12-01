import { GenMapping, addMapping, toEncodedMap } from "@jridgewell/gen-mapping";
import remapping from "@jridgewell/remapping";
import { TraceMap, originalPositionFor, type EncodedSourceMap } from "@jridgewell/trace-mapping";
import MagicString from "magic-string";
import { spliceEdits, type Edit } from "./edits.ts";

// Source maps for the page compiler. Every step that rewrites a module (markers, Sucrase or MDX, the dev shim, import linking,
// NODE_ENV) records how its output maps back to its input; the maps compose into one that points at the page's own source.
// Shared by the service worker, which writes the map, and the frame, which reads it to place a runtime error.

export type SourceMap = EncodedSourceMap;
export type { Edit };

/**
 * A module's text and how it came from the source the author wrote. Maps are built on first use: most served modules never need one.
 * `chain` holds one map per rewrite, newest first, each mapping a text onto the one before it.
 */
export type Mapped = { code: string; file: string; original: string; chain: Array<() => SourceMap> };

const INLINE = /\n\/\/# sourceMappingURL=data:application\/json(?:;charset=utf-8)?;base64,([A-Za-z0-9+/=]+)\s*$/;

/** The source as written, before any rewrite. */
export const original = (options: { code: string; file: string }): Mapped => ({ code: options.code, file: options.file, original: options.code, chain: [] });

function editMap(options: { code: string; edits: Edit[]; file: string }): SourceMap {
  const text = new MagicString(options.code);
  for (const edit of options.edits) {
    if (edit.start === edit.end) text.prependLeft(edit.start, edit.text);
    else if (edit.text === "") text.remove(edit.start, edit.end);
    else text.update(edit.start, edit.end, edit.text);
  }
  const map = text.generateMap({ source: options.file, hires: "boundary" });
  return { version: 3, file: map.file ?? null, sources: map.sources, names: map.names, mappings: map.mappings };
}

/** `from` with `edits` applied, mapped back to the text it was edited from. */
export function edited(options: { from: Mapped; edits: Edit[] }): Mapped {
  const { from, edits } = options;
  if (edits.length === 0) return from;
  return { ...from, code: spliceEdits(from.code, edits), chain: [() => editMap({ code: from.code, edits, file: from.file }), ...from.chain] };
}

/** `from` replaced by the output of a compiler that returned its own map (Sucrase, MDX); `map` maps `code` onto `from.code`. */
export function compiled(options: { from: Mapped; code: string; map: SourceMap }): Mapped {
  return { ...options.from, code: options.code, chain: [() => options.map, ...options.from.chain] };
}

/** The map from `mapped.code` to the original source, with that source embedded so devtools can show it. */
export function sourceMapOf(mapped: Mapped): SourceMap {
  const maps = mapped.chain.length === 0 ? [editMap({ code: mapped.original, edits: [], file: mapped.file })] : mapped.chain.map((build) => build());
  const composed = JSON.parse(remapping(maps, () => null).toString()) as SourceMap;
  if (composed.sources.length !== 1) throw new Error(`${mapped.file}: composed source map names ${composed.sources.length} sources, expected only the page's own source`);
  return { version: 3, file: null, sources: [mapped.file], sourcesContent: [mapped.original], names: composed.names, mappings: composed.mappings };
}

function toBase64(text: string): string {
  let binary = "";
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** The module text followed by its source map as an inline `sourceMappingURL` comment, which devtools and the frame both read. */
export function withInlineSourceMap(mapped: Mapped): string {
  return `${mapped.code}\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,${toBase64(JSON.stringify(sourceMapOf(mapped)))}`;
}

/** Splits a module's text from its inline source map. Returns undefined when there is none; throws when there is one that is unusable. */
export function readInlineSourceMap(options: { text: string; file: string }): { code: string; map: SourceMap } | undefined {
  const match = INLINE.exec(options.text);
  if (!match) return undefined;
  let map: unknown;
  try { map = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(match[1]!), (char) => char.charCodeAt(0)))); }
  catch (error) { throw new Error(`${options.file}: inline source map is not base64 JSON: ${error instanceof Error ? error.message : String(error)}`); }
  const candidate = map as Partial<SourceMap> | null;
  if (!candidate || typeof candidate !== "object" || candidate.version !== 3 || typeof candidate.mappings !== "string" || !Array.isArray(candidate.sources) || candidate.sources.length !== 1) throw new Error(`${options.file}: inline source map is not a version 3 map of one source`);
  return { code: options.text.slice(0, match.index), map: candidate as SourceMap };
}

/** A module's text that already carries its inline map (a cached compile), as a `Mapped` whose chain is that map. */
export function fromInlineSourceMap(options: { text: string; file: string; original: string }): Mapped {
  const inline = readInlineSourceMap({ text: options.text, file: options.file });
  if (!inline) throw new Error(`${options.file}: cached module has no inline source map`);
  return { code: inline.code, file: options.file, original: options.original, chain: [() => inline.map] };
}

export type OriginalPosition = { source: string; line: number; column: number };

/** The original 1-based line and column of a 1-based generated position, or undefined where the map has no segment for it. */
export function originalPosition(options: { map: SourceMap; line: number; column: number }): OriginalPosition | undefined {
  const found = originalPositionFor(new TraceMap(options.map), { line: options.line, column: options.column - 1 });
  if (found.source === null || found.line === null || found.column === null) return undefined;
  return { source: found.source, line: found.line, column: found.column + 1 };
}

/** A `SourceMapGenerator` for `@mdx-js/mdx`'s `SourceMapGenerator` option, backed by the same mapping library as the rest of the chain. */
export class MdxSourceMapGenerator {
  readonly file: string;
  readonly #map: GenMapping;
  constructor(options: { file: string }) { this.file = options.file; this.#map = new GenMapping({ file: options.file }); }
  addMapping(mapping: { source: string; generated: { line: number; column: number }; original: { line: number; column: number }; name?: string | undefined }) {
    const { source, generated, original: at, name } = mapping;
    if (name === undefined) addMapping(this.#map, { source, generated, original: at });
    else addMapping(this.#map, { source, generated, original: at, name });
  }
  toJSON(): SourceMap {
    const { file, sources, names, mappings } = toEncodedMap(this.#map);
    return { version: 3, file: file ?? null, sources: [...sources], names: [...names], mappings };
  }
}
