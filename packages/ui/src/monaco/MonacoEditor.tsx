import Editor, { loader, type Monaco } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import type { editor } from "monaco-editor";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLatest } from "../hooks/use-latest";
import { attachEditorCompletions } from "./completion-registry";
import { useMonacoTheme } from "./theme-registry";
import { useOverflowWidgetHost } from "./use-overflow-widget-host";
import { useMonacoWorkerFactory } from "./use-monaco-worker";
import type { MonacoEditorProps } from "./types";

loader.config({ monaco });

const DEFAULT_LINE_HEIGHT = 20;
// The frame is border-box with a 1px border on each side.
const FRAME_BORDER = 2;

const DEFAULT_OPTIONS: editor.IStandaloneEditorConstructionOptions = {
  automaticLayout: true,
  fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace)",
  fontSize: 13,
  lineHeight: DEFAULT_LINE_HEIGHT,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  tabSize: 2,
  wordWrap: "on",
  quickSuggestions: { other: true, comments: true, strings: true },
};

type MountedEditor = { instance: editor.IStandaloneCodeEditor; monaco: Monaco };

export function MonacoEditor({
  value,
  onChange,
  readOnly = false,
  language,
  path,
  height,
  theme: requestedTheme,
  options,
  minLines,
  maxLines,
  overflowWidgets,
  completions,
  completionTriggerCharacters = [],
  beforeMount,
  onMount,
  onValidate,
}: MonacoEditorProps) {
  if (!readOnly && !onChange) throw new Error("MonacoEditor requires onChange when editing");
  if (options?.readOnly !== undefined) throw new Error("MonacoEditor: pass readOnly as the readOnly prop, not in options");
  if (options?.overflowWidgetsDomNode !== undefined) throw new Error("MonacoEditor: pass overflowWidgetsDomNode through the overflowWidgets prop, not in options");
  const autoHeight = minLines !== undefined || maxLines !== undefined;
  if (autoHeight && height !== undefined) throw new Error("MonacoEditor: height cannot be combined with minLines/maxLines, which size the editor from its content");
  if (minLines !== undefined && maxLines !== undefined && minLines > maxLines) throw new Error(`MonacoEditor: minLines (${minLines}) is greater than maxLines (${maxLines})`);

  const workers = useMonacoWorkerFactory();
  const theme = useMonacoTheme(requestedTheme);
  const overflowHost = useOverflowWidgetHost(overflowWidgets === "floating");
  const [mountedEditor, setMountedEditor] = useState<MountedEditor | null>(null);
  const [contentHeight, setContentHeight] = useState<number | null>(null);
  // @monaco-editor/react keeps the first onMount it sees, so read the value at
  // mount time through a ref rather than that render's closure.
  const latestValue = useRef(value);
  latestValue.current = value;
  const latestCompletions = useLatest(completions);
  const hasCompletions = completions !== undefined;
  const triggerKey = JSON.stringify(completionTriggerCharacters);

  const editorOptions = useMemo<editor.IStandaloneEditorConstructionOptions>(
    () => ({
      ...DEFAULT_OPTIONS,
      readOnly,
      ...options,
      ...(overflowHost ? { fixedOverflowWidgets: true, overflowWidgetsDomNode: overflowHost } : {}),
    }),
    [options, readOnly, overflowHost],
  );

  useEffect(() => {
    if (!mountedEditor || !autoHeight) return;
    const { instance } = mountedEditor;
    const measure = () => setContentHeight(instance.getContentHeight());
    measure();
    const subscription = instance.onDidContentSizeChange(measure);
    return () => subscription.dispose();
  }, [mountedEditor, autoHeight]);

  useEffect(() => {
    if (!mountedEditor || !hasCompletions) return;
    return attachEditorCompletions(mountedEditor.monaco, mountedEditor.instance, {
      source: () => latestCompletions.current,
      triggerCharacters: JSON.parse(triggerKey) as string[],
    });
  }, [mountedEditor, hasCompletions, triggerKey, latestCompletions]);

  if (!workers) {
    return <div role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">Monaco workers are not configured.</div>;
  }

  const frameHeight = autoHeight
    ? autoFrameHeight({ lines: value.split("\n").length, contentHeight, minLines, maxLines, options: editorOptions })
    : (height ?? "20rem");

  // The frame owns the size; the editor fills it absolutely. Monaco writes its
  // measured pixel width onto its own nodes, so an in-flow editor widened every
  // shrink-to-fit ancestor (a dialog grew to the editor's width), and a
  // percentage height resolved against a frame with none of its own.
  return (
    <div className="relative w-full min-w-0 overflow-hidden rounded-md border border-input" style={{ height: frameHeight }} data-slot="monaco-editor">
      <div className="absolute inset-0">
      <Editor
        value={value}
        onChange={(next) => onChange?.(next ?? "")}
        language={language}
        path={path}
        height="100%"
        theme={theme}
        keepCurrentModel
        {...(beforeMount ? { beforeMount } : {})}
        onMount={(instance, monacoInstance) => {
          // keepCurrentModel remounts onto the model already at `path`, which
          // still holds the text from when the previous editor unmounted.
          if (instance.getValue() !== latestValue.current) instance.setValue(latestValue.current);
          setMountedEditor({ instance, monaco: monacoInstance });
          onMount?.(instance, monacoInstance);
        }}
        {...(onValidate ? { onValidate } : {})}
        options={editorOptions}
      />
      </div>
    </div>
  );
}

/**
 * Frame height for an auto-height editor, in px. Monaco's own content height
 * (which counts wrapped lines) wins once the editor has mounted; until then the
 * value's line count stands in so the frame does not jump on mount.
 */
function autoFrameHeight({ lines, contentHeight, minLines = 1, maxLines = Infinity, options }: {
  lines: number;
  contentHeight: number | null;
  minLines: number | undefined;
  maxLines: number | undefined;
  options: editor.IStandaloneEditorConstructionOptions;
}): number {
  const lineHeight = options.lineHeight || DEFAULT_LINE_HEIGHT;
  const padding = (options.padding?.top ?? 0) + (options.padding?.bottom ?? 0);
  const content = contentHeight ?? lines * lineHeight + padding;
  const clamped = Math.min(Math.max(content, minLines * lineHeight + padding), maxLines * lineHeight + padding);
  return clamped + FRAME_BORDER;
}

export type { Monaco };
