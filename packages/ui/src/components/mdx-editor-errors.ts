/** Markdown the rich editor could not parse, with where in the source it went wrong when that is known. */
export interface MdxEditorParseError {
  kind: "parse";
  message: string;
  /** The markdown that failed to load. */
  source: string;
  /** 1-based line of the failure. */
  line?: number;
  /** 1-based column of the failure. */
  column?: number;
  /** The failing line with a line of context either side and a caret under the column. */
  snippet?: string;
}

/** The rich editor itself could not be loaded (the dynamic import of `@mdxeditor/editor` failed). */
export interface MdxEditorLoadError {
  kind: "load";
  message: string;
}

export type MdxEditorFieldError = MdxEditorParseError | MdxEditorLoadError;

// micromark/MDX position: `(3:15)` or `(3:15-3:16)`, normally the last thing in the message.
const PARENTHESISED_POSITION = /\((\d+):(\d+)(?:-\d+:\d+)?\)/g;
const WORDED_POSITION = /\bline\s+(\d+)(?:\s*,?\s*column\s+(\d+))?/i;

function positionOf(message: string): { line: number; column: number } | null {
  const parenthesised = [...message.matchAll(PARENTHESISED_POSITION)].at(-1);
  if (parenthesised) return { line: Number(parenthesised[1]), column: Number(parenthesised[2]) };
  const worded = WORDED_POSITION.exec(message);
  if (worded) return { line: Number(worded[1]), column: Number(worded[2] ?? 1) };
  return null;
}

function snippetOf({ source, line, column }: { source: string; line: number; column: number }): string | undefined {
  const lines = source.split(/\r?\n/);
  if (line < 1 || line > lines.length) return undefined;
  const first = Math.max(1, line - 1);
  const last = Math.min(lines.length, line + 1);
  const gutter = String(last).length;
  const out: string[] = [];
  for (let number = first; number <= last; number += 1) {
    out.push(`${String(number).padStart(gutter)} | ${lines[number - 1]}`);
    if (number === line) out.push(`${" ".repeat(gutter)} | ${" ".repeat(Math.max(0, column - 1))}^`);
  }
  return out.join("\n");
}

/**
 * Builds the error `MdxEditorField` reports. A `position` the parser attached to its error wins;
 * otherwise one quoted in the message is used.
 */
export function describeMarkdownParseError({
  error,
  source,
  position: parserPosition,
}: {
  error: string;
  source: string;
  position?: { line: number; column: number };
}): MdxEditorParseError {
  const position = parserPosition ?? positionOf(error);
  if (!position) return { kind: "parse", message: error, source };
  const snippet = snippetOf({ source, ...position });
  return { kind: "parse", message: error, source, ...position, ...(snippet ? { snippet } : {}) };
}
