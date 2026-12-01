// Text edits as data: the module rewrites plan them, and the source-map layer replays the same edits to record where text moved.
// Imports nothing, so the build scripts that bundle module-transform stay free of the source-map libraries.

/** Replaces `start` to `end` of the text with `text`; `start === end` inserts. Offsets are into the text the edit was planned for. */
export type Edit = { start: number; end: number; text: string };

/** Applies non-overlapping edits to `code`; inserts at one index land in reverse call order, as repeated insertion at that index would. */
export function spliceEdits(code: string, edits: Edit[]): string {
  let output = code;
  let limit = code.length;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    if (edit.start > edit.end || edit.end > limit) throw new Error(`overlapping or invalid edit ${edit.start}-${edit.end} (the next edit starts at ${limit})`);
    output = `${output.slice(0, edit.start)}${edit.text}${output.slice(edit.end)}`;
    limit = edit.start;
  }
  return output;
}
