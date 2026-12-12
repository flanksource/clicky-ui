import { describe, expect, it } from "vitest";
import { describeMarkdownParseError } from "./mdx-editor-errors";

const SOURCE = ["# Plan", "", "<Journal date=>", "text", "", "last line"].join("\n");

describe("describeMarkdownParseError", () => {
  it("reads the line and column from a micromark position in the message", () => {
    const described = describeMarkdownParseError({
      error: "Error parsing markdown: Unexpected character `>` (U+003E) before attribute value (3:15-3:16)",
      source: SOURCE,
    });
    expect({ line: described.line, column: described.column }).toEqual({ line: 3, column: 15 });
  });

  it("prefers the position the parser attached over one quoted in the message", () => {
    const described = describeMarkdownParseError({
      error: "Unexpected character (1:1)",
      source: SOURCE,
      position: { line: 3, column: 15 },
    });
    expect({ line: described.line, column: described.column }).toEqual({ line: 3, column: 15 });
  });

  it("reads a plain `line N, column M` position", () => {
    const described = describeMarkdownParseError({ error: "Could not parse at line 4, column 2", source: SOURCE });
    expect({ line: described.line, column: described.column }).toEqual({ line: 4, column: 2 });
  });

  it("uses the last parenthesised position when the message quotes other numbers", () => {
    const described = describeMarkdownParseError({
      error: "Expected 12:30 pm; Unexpected end of file (6:10)",
      source: SOURCE,
    });
    expect({ line: described.line, column: described.column }).toEqual({ line: 6, column: 10 });
  });

  it("draws the failing line with one line of context either side and a caret under the column", () => {
    const described = describeMarkdownParseError({ error: "bad tag (3:15)", source: SOURCE });
    expect(described.snippet).toBe(
      ["2 | ", "3 | <Journal date=>", "  |               ^", "4 | text"].join("\n"),
    );
  });

  it("pads line numbers so the gutter stays aligned across digit counts", () => {
    const source = Array.from({ length: 11 }, (_, index) => `row ${index + 1}`).join("\n");
    const described = describeMarkdownParseError({ error: "bad (10:1)", source });
    expect(described.snippet?.split("\n")).toEqual([" 9 | row 9", "10 | row 10", "   | ^", "11 | row 11"]);
  });

  it("returns only the message when it carries no position", () => {
    const described = describeMarkdownParseError({ error: "Unsupported markdown syntax: html", source: SOURCE });
    expect(described).toEqual({ kind: "parse", message: "Unsupported markdown syntax: html", source: SOURCE });
  });

  it("ignores a position past the end of the source rather than inventing a snippet", () => {
    const described = describeMarkdownParseError({ error: "bad (99:1)", source: SOURCE });
    expect(described).toEqual({ kind: "parse", message: "bad (99:1)", source: SOURCE, line: 99, column: 1 });
  });
});
