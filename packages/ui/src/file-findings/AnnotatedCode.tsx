import type { DropdownMenuItem } from "../overlay/DropdownMenu";
import { ProblemActions } from "../data/diagnostics/ProblemActions";
import type { editor as MonacoEditorApi, IDisposable } from "monaco-editor";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CommentProvider } from "../comments/CommentProvider";
import { CommentSidePanel } from "../comments/CommentSidePanel";
import { useCommentContext } from "../comments/comment-context";
import type { CommentScrollOptions } from "../comments/comment-context";
import type { CommentAnchor } from "../comments/comment-types";
import { cn } from "../lib/utils";
import type { Monaco } from "../monaco";
import { MonacoEditor } from "../monaco/MonacoEditor";
import { sourceCommentActions, type SourceComments } from "../monaco/source-comments";
import {
  FINDINGS_COMMENT_CONFIG,
  findingsToComments,
  lineAnchor,
  lineOfAnchor,
  lineRangeAnchorResolver,
} from "./findings-comments";
import { FindingRow } from "./file-review/FindingRow";
import { bySeverityThenLine } from "./file-review/marks";
import { registerFindingsLanguages } from "./findings-languages";
import { findingsLanguageForPath } from "./monaco-language";
import type { FileFinding, LintSeverity } from "./types";

export type AnnotatedCodeProps = {
  /** Path of the file; picks the language and names the editor model. */
  path: string;
  workDir?: string | undefined;
  source: string;
  findings: readonly FileFinding[];
  /** Line to reveal and, when a finding starts on it, to focus. Controlled by the host. */
  line?: number | undefined;
  /** 1-based column on `line`: the editor puts its cursor there and takes focus. */
  column?: number | undefined;
  /** Called with a finding's first line when the reader clicks a line it covers. */
  onLineChange?: ((line: number) => void) | undefined;
  /** Extra controls under each finding's thread, e.g. an ignore action. */
  getFindingActions?: ((finding: FileFinding) => DropdownMenuItem[]) | undefined;
  /** Makes the editor editable and receives every edit; without it the editor is read-only. */
  onChange?: ((source: string) => void) | undefined;
  /** Lists each line's findings under it, worst first, as the review source view does. */
  inlineFindings?: boolean | undefined;
  /**
   * People's threads on line ranges: a gutter marker on each range, and a
   * Comment action on the selection (plus a click on an empty gutter line)
   * that calls `onCreate`. Lines a finding covers do not start threads from the gutter.
   */
  sourceComments?: SourceComments | undefined;
  className?: string | undefined;
};

type MountedEditor = { editor: MonacoEditorApi.IStandaloneCodeEditor; monaco: Monaco };

const MARKER_OWNER = "findings";

// Tailwind utilities, so the library's own stylesheet scan emits them; Monaco
// only applies the class names to its decoration elements. Monaco replaces
// every character outside [a-zA-Z0-9_-] in a decoration class with a space,
// so none of these may use `/`, `.`, `[` or `:` (no `bg-red-500/10`, `px-1.5`
// or `ml-[5px]`). The tint is a text-free overlay, so `opacity-10` stands in
// for an alpha background.
const LINE_TINT: Record<LintSeverity, string> = {
  error: "bg-red-500 opacity-10",
  warning: "bg-amber-500 opacity-10",
  info: "bg-sky-500 opacity-10",
};
const GLYPH_BASE = "ml-1 mt-1 size-3 rounded-full";
const GLYPH: Record<LintSeverity, string> = {
  error: `${GLYPH_BASE} bg-red-500`,
  warning: `${GLYPH_BASE} bg-amber-500`,
  info: `${GLYPH_BASE} bg-sky-500`,
};
const THREAD_GLYPH = `${GLYPH_BASE} bg-primary`;
/** Height of one FindingRow (`h-5`) in an inline-findings view zone. */
const FINDING_ROW_PX = 20;

function markerSeverity(monaco: Monaco, severity: LintSeverity): number {
  const { MarkerSeverity } = monaco;
  return { error: MarkerSeverity.Error, warning: MarkerSeverity.Warning, info: MarkerSeverity.Info }[severity];
}

function modelPath(workDir: string | undefined, file: string): string {
  const path = file.startsWith("/") ? file : `${workDir ?? ""}/${file}`;
  return `file:///${path.replace(/^\/+/, "").split("/").map(encodeURIComponent).join("/")}`;
}

/** The editor-model markers for `findings`: the finding's range when it has one, else the rest of its line. */
function toMarkers(
  findings: readonly FileFinding[],
  model: MonacoEditorApi.ITextModel,
  monaco: Monaco,
): MonacoEditorApi.IMarkerData[] {
  return findings.map((finding) => {
    const endLineNumber = finding.endLine ?? finding.line;
    return {
      severity: markerSeverity(monaco, finding.severity),
      message: finding.message,
      source: finding.source,
      ...(finding.rule ? { code: finding.rule } : {}),
      startLineNumber: finding.line,
      startColumn: finding.column ?? 1,
      endLineNumber,
      endColumn: finding.endColumn ?? model.getLineMaxColumn(endLineNumber),
    };
  });
}

type FindingZone = { line: number; findings: FileFinding[]; node: HTMLDivElement };

/** One view zone under each line that has findings, holding the line's findings worst first. */
function useFindingZones(mounted: MountedEditor | null, findings: readonly FileFinding[], enabled: boolean): FindingZone[] {
  const [zones, setZones] = useState<FindingZone[]>([]);
  useEffect(() => {
    if (!mounted || !enabled) return setZones([]);
    const byLine = new Map<number, FileFinding[]>();
    for (const finding of findings) byLine.set(finding.line, [...(byLine.get(finding.line) ?? []), finding]);
    const next = [...byLine].map(([line, onLine]) => ({ line, findings: onLine.sort(bySeverityThenLine), node: document.createElement("div") }));
    const ids: string[] = [];
    mounted.editor.changeViewZones((accessor) => {
      for (const zone of next)
        ids.push(accessor.addZone({ afterLineNumber: zone.line, heightInPx: zone.findings.length * FINDING_ROW_PX, domNode: zone.node, suppressMouseDown: true }));
    });
    setZones(next);
    return () => mounted.editor.changeViewZones((accessor) => ids.forEach((id) => accessor.removeZone(id)));
  }, [mounted, findings, enabled]);
  return zones;
}

/** The first finding whose line range covers `line`. */
function findingCovering(findings: readonly FileFinding[], line: number): FileFinding | undefined {
  return findings.find((f) => f.line <= line && line <= (f.endLine ?? f.line));
}

function CodeBody({
  mounted,
  onMount,
  contentElement,
  path,
  workDir,
  source,
  findings,
  line,
  column,
  onLineChange,
  getFindingActions,
  onChange,
  inlineFindings,
  sourceComments,
  className,
}: AnnotatedCodeProps & {
  mounted: MountedEditor | null;
  onMount: (mounted: MountedEditor) => void;
  contentElement: { current: HTMLDivElement | null };
}) {
  const ctx = useCommentContext();
  const { focusAnchor, focusedAnchor, commentMeta } = ctx;

  const findingsById = useMemo(() => {
    const comments = findingsToComments(findings);
    return new Map(comments.map((comment, i) => [comment.id, findings[i]!]));
  }, [findings]);

  // Markers and gutter decorations follow the findings.
  useEffect(() => {
    if (!mounted) return;
    const { editor, monaco } = mounted;
    const model = editor.getModel();
    if (!model) return;
    editor.updateOptions({ glyphMargin: true });
    monaco.editor.setModelMarkers(model, MARKER_OWNER, toMarkers(findings, model, monaco));
    const decorations = editor.createDecorationsCollection(
      findings.map((finding) => ({
        range: {
          startLineNumber: finding.line,
          startColumn: 1,
          endLineNumber: finding.endLine ?? finding.line,
          endColumn: 1,
        },
        options: {
          isWholeLine: true,
          className: LINE_TINT[finding.severity],
          glyphMarginClassName: GLYPH[finding.severity],
          glyphMarginHoverMessage: { value: finding.message },
        },
      })),
    );
    return () => {
      decorations.clear();
      monaco.editor.setModelMarkers(model, MARKER_OWNER, []);
    };
  }, [mounted, findings]);
  const zones = useFindingZones(mounted, findings, inlineFindings === true);
  const selectFinding = useCallback(
    (finding: FileFinding) => {
      focusAnchor(lineAnchor(finding.line));
      onLineChange?.(finding.line);
    },
    [focusAnchor, onLineChange],
  );

  const threads = useRef(sourceComments);
  useEffect(() => {
    threads.current = sourceComments;
  });
  const threadsEnabled = sourceComments !== undefined;
  const canStartThreads = sourceComments?.onCreate !== undefined;
  useEffect(() => {
    if (!mounted || !threadsEnabled) return;
    const actions = sourceCommentActions(mounted.editor, () => {
      const current = threads.current;
      return current && { ...current, canCreateOnLine: (line) => !findingCovering(findings, line) && (current.canCreateOnLine?.(line) ?? true) };
    });
    return () => actions.dispose();
  }, [mounted, threadsEnabled, canStartThreads, findings]);
  useEffect(() => {
    if (!mounted || !sourceComments) return;
    const decorations = mounted.editor.createDecorationsCollection(
      sourceComments.ranges.map((range) => ({
        range: { startLineNumber: range.startLine, startColumn: 1, endLineNumber: range.endLine, endColumn: 1 },
        options: { isWholeLine: true, glyphMarginClassName: THREAD_GLYPH, glyphMarginHoverMessage: { value: "Open comment" } },
      })),
    );
    return () => decorations.clear();
  }, [mounted, sourceComments]);

  // Clicking a line a finding covers focuses its thread in the rail.
  useEffect(() => {
    if (!mounted) return;
    const { editor } = mounted;
    const subscription = editor.onMouseDown((event) => {
      const clicked = event.target.position?.lineNumber;
      const finding = clicked === undefined ? undefined : findingCovering(findings, clicked);
      if (finding) selectFinding(finding);
    });
    return () => subscription.dispose();
  }, [mounted, findings, selectFinding]);

  // The rail aligns to the editor's scroll position by listening for `scroll`
  // on the content element, which an editor's internal scrolling never fires.
  useEffect(() => {
    const element = contentElement.current;
    if (!mounted || !element) return;
    const notify = () => element.dispatchEvent(new Event("scroll"));
    const subscription: IDisposable = mounted.editor.onDidScrollChange(notify);
    notify();
    return () => subscription.dispose();
  }, [mounted, contentElement]);

  const revealAnchor = line === undefined ? undefined : lineAnchor(line);
  const revealHasComment = revealAnchor !== undefined && Boolean(commentMeta[revealAnchor]);
  useLayoutEffect(() => {
    if (!mounted || line === undefined) return;
    mounted.editor.revealLineInCenter(line);
    if (column !== undefined) {
      mounted.editor.setPosition({ lineNumber: line, column });
      mounted.editor.focus();
    }
  }, [mounted, line, column]);
  useLayoutEffect(() => {
    if (mounted && revealAnchor !== undefined && revealHasComment) focusAnchor(revealAnchor);
  }, [mounted, revealAnchor, revealHasComment, focusAnchor]);

  return (
    <div className={cn("flex h-full min-h-0", className)} data-annotated-code="">
      <div
        ref={(element) => {
          ctx.contentRef.current = element;
          contentElement.current = element;
        }}
        className="min-w-0 flex-1 [&_[data-slot=monaco-editor]]:h-full [&_[data-slot=monaco-editor]]:rounded-none [&_[data-slot=monaco-editor]]:border-0"
      >
        <MonacoEditor
          {...(onChange ? { onChange } : { readOnly: true })}
          value={source}
          language={findingsLanguageForPath(path)}
          path={modelPath(workDir, path)}
          height="100%"
          beforeMount={(monaco) => registerFindingsLanguages(monaco.languages)}
          onMount={(editor, monaco) => onMount({ editor, monaco })}
        />
        {zones.map((zone) =>
          createPortal(
            <div className="leading-5">
              {zone.findings.map((finding) => (
                <FindingRow
                  key={`${finding.rule}:${finding.message}`}
                  finding={finding}
                  selected={focusedAnchor === lineAnchor(finding.line)}
                  onSelect={selectFinding}
                  getFindingActions={getFindingActions}
                  truncate
                />
              ))}
            </div>,
            zone.node,
            zone.line,
          ),
        )}
      </div>
      {findings.length > 0 && (
        <div className="shrink-0 overflow-y-auto border-l border-border px-density-3">
          <CommentSidePanel
            focusedAlignment="anchor"
            formatAnchorLabel={(anchor) => `line ${lineOfAnchor(anchor)}`}
            renderRootDetails={(comment) => {
              const finding = findingsById.get(comment.id);
              return finding && getFindingActions ? <ProblemActions items={getFindingActions(finding)} /> : null;
            }}
          />
        </div>
      )}
    </div>
  );
}

/**
 * A source file in a Monaco editor with its findings as markers, as gutter
 * dots and as read-only comment threads in a rail beside it. The editor is
 * read-only unless `onChange` is given. Needs a
 * `MonacoProvider` above it. The rail and the editor share one anchor scheme
 * (`line:<n>`): the rail asks the editor where a line is and tells it to
 * reveal one.
 */
export function AnnotatedCode({ findings, ...props }: AnnotatedCodeProps) {
  const [mounted, setMounted] = useState<MountedEditor | null>(null);
  const contentElement = useRef<HTMLDivElement | null>(null);
  const comments = useMemo(() => findingsToComments(findings), [findings]);

  const getAnchorTop = useCallback(
    (anchor: CommentAnchor): number | null => {
      const container = contentElement.current;
      const model = mounted?.editor.getModel();
      const dom = mounted?.editor.getDomNode();
      if (!mounted || !container || !model || !dom) return null;
      const line = lineOfAnchor(anchor);
      if (line > model.getLineCount()) return null;
      const editorOffset = dom.getBoundingClientRect().top - container.getBoundingClientRect().top;
      return editorOffset + mounted.editor.getTopForLineNumber(line) - mounted.editor.getScrollTop();
    },
    [mounted],
  );

  const onScrollToAnchor = useCallback(
    (anchor: CommentAnchor, options: CommentScrollOptions): boolean => {
      if (!mounted) return false;
      const { editor, monaco } = mounted;
      const line = lineOfAnchor(anchor);
      if (line > (editor.getModel()?.getLineCount() ?? 0)) return false;
      editor.revealLineInCenter(
        line,
        options.behavior === "smooth" ? monaco.editor.ScrollType.Smooth : monaco.editor.ScrollType.Immediate,
      );
      return true;
    },
    [mounted],
  );

  return (
    <CommentProvider
      comments={comments}
      config={FINDINGS_COMMENT_CONFIG}
      resolveAnchor={lineRangeAnchorResolver}
      getAnchorTop={getAnchorTop}
      onScrollToAnchor={onScrollToAnchor}
      initialRailMode="all"
    >
      <CodeBody
        mounted={mounted}
        onMount={setMounted}
        contentElement={contentElement}
        findings={findings}
        {...props}
      />
    </CommentProvider>
  );
}
