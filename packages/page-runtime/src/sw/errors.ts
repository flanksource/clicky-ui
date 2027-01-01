import type { RuntimeError, RuntimePhase } from "../schema.ts";
import type { LinkActivity } from "./link-activity.ts";

export class RuntimeFailure extends Error {
  readonly detail: RuntimeError;
  activity?: LinkActivity;
  /** The same request may succeed a moment later; see retry.ts. */
  transient = false;
  constructor(options: RuntimeError) { super(options.message); this.name = "RuntimeFailure"; this.detail = options; }
}

/** A stack frame in a served module: its URL (query included), its path after `/src/` or `/npm/`, and its 1-based position in that module's served text. */
export type StackLocation = { url: string; file: string; line: number; column: number };

/** The first frame of an error's stack that is a served page or package module. */
export function stackLocation(error: unknown): StackLocation | undefined {
  if (!(error instanceof Error)) return undefined;
  for (const token of (error.stack ?? "").split(/\s+/)) {
    const frame = token.replace(/^\(/, "").replace(/\)$/, "");
    const start = frame.search(/\/(?:src|npm)\//);
    if (start === -1) continue;
    const columnAt = frame.lastIndexOf(":");
    const lineAt = frame.lastIndexOf(":", columnAt - 1);
    if (lineAt < 0) continue;
    const line = frame.slice(lineAt + 1, columnAt);
    const column = frame.slice(columnAt + 1);
    if (!/^\d+$/.test(line) || !/^\d+$/.test(column)) continue;
    return { url: frame.slice(0, lineAt), file: decodeURIComponent(frame.slice(start + 5, lineAt).split("?")[0]!), line: Number(line), column: Number(column) };
  }
  return undefined;
}

export function runtimeError(options: { error: unknown; phase: RuntimePhase; file: string }): RuntimeError {
  if (options.error instanceof RuntimeFailure) return options.error.detail;
  const message = options.error instanceof Error ? options.error.message : String(options.error);
  const frame = stackLocation(options.error);
  if (frame) return { phase: options.phase, file: frame.file, message, line: frame.line, column: frame.column };
  const location = /(?:\(|:)(\d+):(\d+)\)?/.exec(message);
  return { phase: options.phase, file: options.file, message, ...(location ? { line: Number(location[1]), column: Number(location[2]) } : {}) };
}
