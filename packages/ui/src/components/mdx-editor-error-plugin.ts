type MdxEditorModule = typeof import("@mdxeditor/editor");

export interface MarkdownErrorPosition {
  line: number;
  column: number;
}

export interface ReportedMarkdownError {
  error: string;
  source: string;
  position?: MarkdownErrorPosition;
}

/**
 * Exports `@mdxeditor/editor` 4.0.x ships at runtime (`dist/index.js`) but leaves out of its type
 * declarations, declared here so the dependency on them is one visible seam. `mdastExtensions$` is
 * typed as a cell like `syntaxExtensions$`; it is only ever read and handed on as `unknown`.
 */
interface MdxEditorUndeclaredExports {
  importMarkdownToLexical?: (options: {
    root: never;
    visitors: never[];
    markdown: string;
    syntaxExtensions: unknown;
    mdastExtensions: unknown;
    jsxComponentDescriptors: never[];
    directiveDescriptors: never[];
    codeBlockEditorDescriptors: never[];
    defaultCodeBlockLanguage: string;
  }) => void;
  mdastExtensions$?: MdxEditorModule["syntaxExtensions$"];
}

type PlaceLike = { line?: unknown; column?: unknown };

const isPlace = (value: unknown): value is { line: number; column: number } =>
  typeof (value as PlaceLike | undefined)?.line === "number" && typeof (value as PlaceLike).column === "number";

/**
 * Position carried by the parser's own error (a `VFileMessage`): `line`/`column` on the message, or
 * `place` as a point or a `{ start, end }` range.
 */
function positionOfParserError(cause: unknown): MarkdownErrorPosition | undefined {
  if (typeof cause !== "object" || cause === null) return undefined;
  const { line, column, place } = cause as PlaceLike & { place?: { start?: unknown } & PlaceLike };
  if (isPlace({ line, column })) return { line: line as number, column: column as number };
  const point = place?.start ?? place;
  return isPlace(point) ? { line: point.line, column: point.column } : undefined;
}

/**
 * MDXEditor reports a parse failure as `{ error: message, source }` and drops the position the
 * parser attached to the error, so a micromark failure arrives with no line to point at. This plugin
 * listens for that failure and parses the same source again with the editor's own syntax extensions
 * (parsing runs before the Lexical tree, visitors or descriptors are touched, so none are needed) to
 * recover the position. Failures that are not a parser error — an unsupported construct found later —
 * have no position to recover and are reported with the message alone.
 *
 * When the installed MDXEditor does not export the parser (a different major), recovery is off and
 * a warning says so; errors are still reported, positioned only when the message quotes one.
 */
export function createMarkdownErrorPlugin(mdx: MdxEditorModule, report: (error: ReportedMarkdownError) => void) {
  const { importMarkdownToLexical, mdastExtensions$ } = mdx as MdxEditorModule & MdxEditorUndeclaredExports;
  const canRecoverPosition = typeof importMarkdownToLexical === "function" && mdastExtensions$ !== undefined;
  if (!canRecoverPosition) {
    console.warn("MdxEditorField: @mdxeditor/editor no longer exports importMarkdownToLexical/mdastExtensions$; parse errors will carry no line unless their message quotes one");
  }

  return mdx.realmPlugin({
    init(realm) {
      realm.sub(mdx.markdownProcessingError$, (failure) => {
        if (!failure) return;
        let position: MarkdownErrorPosition | undefined;
        if (canRecoverPosition) {
          try {
            importMarkdownToLexical({
              root: undefined as never,
              visitors: [],
              markdown: failure.source,
              syntaxExtensions: realm.getValue(mdx.syntaxExtensions$),
              mdastExtensions: realm.getValue(mdastExtensions$),
              jsxComponentDescriptors: [],
              directiveDescriptors: [],
              codeBlockEditorDescriptors: [],
              defaultCodeBlockLanguage: "",
            });
          } catch (error) {
            if (error instanceof mdx.MarkdownParseError) position = positionOfParserError(error.cause);
          }
        }
        report({ ...failure, ...(position ? { position } : {}) });
      });
    },
  })();
}
