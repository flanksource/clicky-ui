import Editor, { loader, type Monaco } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import { useRef } from "react";
import { useResolvedTheme } from "../hooks/use-theme";
import { useMonacoWorkerFactory } from "./use-monaco-worker";
import type { MonacoEditorProps } from "./types";

loader.config({ monaco });

export function MonacoEditor({
  value,
  onChange,
  readOnly = false,
  language,
  path,
  height = "20rem",
  beforeMount,
  onMount,
  onValidate,
}: MonacoEditorProps) {
  if (!readOnly && !onChange) throw new Error("MonacoEditor requires onChange when editing");
  const workers = useMonacoWorkerFactory();
  const theme = useResolvedTheme() === "dark" ? "vs-dark" : "light";
  // @monaco-editor/react keeps the first onMount it sees, so read the value at
  // mount time through a ref rather than that render's closure.
  const latestValue = useRef(value);
  latestValue.current = value;

  if (!workers) {
    return <div role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">Monaco workers are not configured.</div>;
  }

  // The frame owns the size; the editor fills it absolutely. Monaco writes its
  // measured pixel width onto its own nodes, so an in-flow editor widened every
  // shrink-to-fit ancestor (a dialog grew to the editor's width), and a
  // percentage height resolved against a frame with none of its own.
  return (
    <div className="relative w-full min-w-0 overflow-hidden rounded-md border border-input" style={{ height }} data-slot="monaco-editor">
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
          onMount?.(instance, monacoInstance);
        }}
        {...(onValidate ? { onValidate } : {})}
        options={{
          readOnly,
          automaticLayout: true,
          fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace)",
          fontSize: 13,
          lineHeight: 20,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          tabSize: 2,
          wordWrap: "on",
          quickSuggestions: { other: true, comments: true, strings: true },
        }}
      />
      </div>
    </div>
  );
}

export type { Monaco };
