import type { RuntimeError, RuntimePhase } from "../schema.ts";
import { RuntimeFailure, runtimeError, stackLocation } from "../sw/errors.ts";
import { originalPosition, readInlineSourceMap } from "../sw/source-map.ts";

/** Page sources the worker compiles with a source map: their stack positions are in generated code until mapped. */
const COMPILED_SOURCE = /\.(?:tsx?|jsx|mdx?|m?js)$/;

async function fetchModule(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

function withoutPosition(detail: RuntimeError): RuntimeError {
  const located = { ...detail };
  delete located.line; delete located.column;
  return located;
}

/** Whether `error` carries a stack frame in a page source module, so its reported position is in compiled code. */
export function needsSourceMap(error: unknown): boolean {
  if (error instanceof RuntimeFailure || (error && typeof error === "object" && "pageRuntime" in error)) return false;
  const frame = stackLocation(error);
  return frame !== undefined && /^https?:\/\/[^/]+\/src\//.test(frame.url) && COMPILED_SOURCE.test(frame.file);
}

/**
 * Places a runtime error in the author's source. The stack's frame is a position in the compiled module the worker served, so the
 * module's inline source map is read back from that same URL and the position mapped through it. A module that should carry a map and
 * does not, or a map that is malformed, throws; a position the map has no segment for (generated code) is reported without a
 * line and column rather than with the compiled ones.
 */
export async function mapRuntimeError(options: { error: unknown; detail: RuntimeError; fetchModule?: (url: string) => Promise<string> }): Promise<RuntimeError> {
  const { error, detail } = options;
  const frame = stackLocation(error);
  if (!frame || !needsSourceMap(error)) return detail;
  const inline = readInlineSourceMap({ text: await (options.fetchModule ?? fetchModule)(frame.url), file: frame.file });
  if (!inline) throw new Error(`${frame.file}: the served module has no inline source map`);
  const position = originalPosition({ map: inline.map, line: frame.line, column: frame.column });
  return position ? { ...detail, file: position.source, line: position.line, column: position.column } : withoutPosition(detail);
}

/** The runtime error for a failure caught in the frame, placed in the author's source when its stack is in a page module. */
export async function locateRuntimeError(options: { error: unknown; phase: RuntimePhase; file: string }): Promise<RuntimeError> {
  const detail = runtimeError(options);
  try { return await mapRuntimeError({ error: options.error, detail }); }
  catch (failure) { return unmappedRuntimeError(detail, failure); }
}

/** `detail` without its compiled position and naming why it could not be mapped, so a failed lookup is reported rather than hidden. */
export function unmappedRuntimeError(detail: RuntimeError, failure: unknown): RuntimeError {
  return { ...withoutPosition(detail), message: `${detail.message} (source location unavailable: ${failure instanceof Error ? failure.message : String(failure)})` };
}
