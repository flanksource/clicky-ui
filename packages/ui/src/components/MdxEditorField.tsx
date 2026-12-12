import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "../lib/utils";
import type { FormSize } from "./json-schema-form-size";
import { inputClass } from "./json-schema-form-utils";
import { Button } from "./button";
import { ClearableFieldGroup } from "./clearable-field-group";
import { createMdxEditorPlugins } from "./mdx-editor-field-plugins";
import { createMarkdownErrorPlugin, type ReportedMarkdownError } from "./mdx-editor-error-plugin";
import { describeMarkdownParseError, type MdxEditorFieldError } from "./mdx-editor-errors";
import type { MdxEditorFieldProps } from "./mdx-editor-options";

type MdxEditorModule = typeof import("@mdxeditor/editor");

export type {
  MdxEditorFieldError,
  MdxEditorLoadError,
  MdxEditorParseError,
} from "./mdx-editor-errors";
export type {
  MdxEditorAdmonitionOptions,
  MdxEditorCalloutOptions,
  MdxEditorCodeBlockEditorContext,
  MdxEditorCodeBlockEditorDescriptor,
  MdxEditorCodeBlockEditorProps,
  MdxEditorCodeBlockLanguage,
  MdxEditorCodeBlockOptions,
  MdxEditorCodeMirrorOptions,
  MdxEditorDiffModeOptions,
  MdxEditorFieldProps,
  MdxEditorHeadingLevel,
  MdxEditorImageOptions,
  MdxEditorImagePreviewHandler,
  MdxEditorImageUploadHandler,
  MdxEditorInsertJsx,
  MdxEditorJsxAttribute,
  MdxEditorJsxComponentDescriptor,
  MdxEditorJsxEditorProps,
  MdxEditorJsxNode,
  MdxEditorLinkOptions,
  MdxEditorPlugin,
  MdxEditorPluginOptions,
  MdxEditorRuntime,
  MdxEditorToolbarOptions,
  MdxEditorViewMode,
} from "./mdx-editor-options";

/**
 * What a host can do to the document without owning its text: read it, replace it, put the cursor
 * in it, and insert at the cursor. Works on the rich editor and, while that is unavailable (loading,
 * a parse error, a failed import), on the source textarea that stands in for it.
 */
export interface MdxEditorHandle {
  getMarkdown: () => string;
  /** Replaces the document and reports it through `onChange`. */
  setMarkdown: (markdown: string) => void;
  focus: () => void;
  /** Inserts at the cursor (at the selection, in the source textarea) and reports it through `onChange`. */
  insertMarkdown: (markdown: string) => void;
}

interface MdxEditorMethods {
  focus: () => void;
  getContentEditableHTML: () => string;
  getMarkdown: () => string;
  getSelectionMarkdown: () => string;
  insertMarkdown: (markdown: string) => void;
  setMarkdown: (markdown: string) => void;
}

const EDITOR_MIN_HEIGHT_CLASS: Record<FormSize, string> = {
  xs: "min-h-32",
  sm: "min-h-36",
  md: "min-h-40",
  lg: "min-h-48",
  xl: "min-h-56",
};

// The editor root is a column: toolbar, then the scrolling document. `min-h-0` lets the document
// shrink below its content so it scrolls instead of stretching the root.
const FULL_HEIGHT_ROOT_CLASS =
  "flex h-full min-h-0 flex-col [&_.mdxeditor-root-contenteditable]:min-h-0 [&_.mdxeditor-root-contenteditable]:flex-1 [&_.mdxeditor-root-contenteditable]:overflow-y-auto";

let mdxEditorModulePromise: Promise<MdxEditorModule> | null = null;

function loadMdxEditorModule(): Promise<MdxEditorModule> {
  mdxEditorModulePromise ??= import("@mdxeditor/editor").catch((error: unknown) => {
    // A failed import must not be cached, or Retry would replay the same rejection.
    mdxEditorModulePromise = null;
    throw error;
  });
  return mdxEditorModulePromise;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export const MdxEditorField = forwardRef<MdxEditorHandle, MdxEditorFieldProps>(function MdxEditorField(
  {
    id,
    value = "",
    onChange,
    readOnly = false,
    disabled = false,
    size = "md",
    placeholder,
    className,
    contentClassName,
    textareaClassName,
    "aria-label": ariaLabel,
    commitInitialMarkdownNormalize = false,
    clearable,
    onClear,
    clearLabel,
    fullHeight = false,
    onError,
    wrapEditor,
    ...pluginOptions
  },
  ref,
) {
  const [mdx, setMdx] = useState<MdxEditorModule | null>(null);
  const [failure, setFailure] = useState<MdxEditorFieldError | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const editorRef = useRef<MdxEditorMethods>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastValueRef = useRef(value);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const readonly = readOnly || disabled;

  useEffect(() => {
    let cancelled = false;
    loadMdxEditorModule().then(
      (mod) => {
        if (!cancelled) setMdx(mod);
      },
      (error: unknown) => {
        if (cancelled) return;
        const loadError: MdxEditorFieldError = { kind: "load", message: messageOf(error) };
        setFailure(loadError);
        onErrorRef.current?.(loadError);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [loadAttempt]);

  useEffect(() => {
    if (!mdx || value === lastValueRef.current) return;
    lastValueRef.current = value;
    setFailure((current) => (current?.kind === "parse" ? null : current));
    editorRef.current?.setMarkdown(value);
  }, [mdx, value]);

  const commit = useCallback(
    (next: string, initialMarkdownNormalize = false) => {
      if (initialMarkdownNormalize && !commitInitialMarkdownNormalize) return;
      lastValueRef.current = next;
      onChange?.(next);
    },
    [commitInitialMarkdownNormalize, onChange],
  );

  useImperativeHandle(
    ref,
    () => ({
      getMarkdown: () => editorRef.current?.getMarkdown() ?? textareaRef.current?.value ?? lastValueRef.current,
      setMarkdown: (markdown) => {
        editorRef.current?.setMarkdown(markdown);
        commit(markdown);
      },
      focus: () => (editorRef.current ?? textareaRef.current)?.focus(),
      insertMarkdown: (markdown) => {
        if (editorRef.current) {
          editorRef.current.insertMarkdown(markdown);
          return;
        }
        const source = textareaRef.current;
        if (!source) throw new Error("MdxEditorField.insertMarkdown: neither the rich editor nor the source textarea is mounted");
        commit(`${source.value.slice(0, source.selectionStart)}${markdown}${source.value.slice(source.selectionEnd)}`);
      },
    }),
    [commit],
  );

  const reportError = useCallback((error: ReportedMarkdownError) => {
    const parseError = describeMarkdownParseError(error);
    queueMicrotask(() => {
      setFailure(parseError);
      onErrorRef.current?.(parseError);
    });
  }, []);

  const plugins = useMemo(
    () => (mdx ? [...createMdxEditorPlugins(mdx, pluginOptions), createMarkdownErrorPlugin(mdx, reportError)] : []),
    [mdx, pluginOptions, reportError],
  );

  if (!mdx || failure) {
    const fallbackAriaLabel =
      ariaLabel ??
      (failure ? "Markdown source" : id ? undefined : "Markdown");
    return (
      <ClearableFieldGroup clearable={clearable === true && !readonly && value !== ""} {...(onClear ? { onClear } : {})} {...(clearLabel ? { clearLabel } : {})}>
        {failure && (
          <div role="alert" className="mb-2 space-y-1 text-sm text-destructive">
            <p>
              {failure.kind === "load" ? "Rich text editor could not be loaded" : "Markdown could not be loaded"}:{" "}
              {failure.message}
              {failure.kind === "parse" && failure.line !== undefined && (
                <span className="font-medium">
                  {" "}
                  (line {failure.line}
                  {failure.column !== undefined ? `, column ${failure.column}` : ""})
                </span>
              )}
            </p>
            {failure.kind === "parse" && failure.snippet && (
              <pre className="overflow-x-auto rounded border border-border bg-background px-2 py-1 font-mono text-xs leading-relaxed text-foreground">
                <code>{failure.snippet}</code>
              </pre>
            )}
          </div>
        )}
        <textarea
          ref={textareaRef}
          id={id}
          data-jsf-input
          rows={6}
          aria-label={fallbackAriaLabel}
          className={cn(
            inputClass(size),
            "h-auto resize-y font-mono",
            fullHeight ? "h-full min-h-0 flex-1" : EDITOR_MIN_HEIGHT_CLASS[size],
            textareaClassName,
          )}
          value={value}
          disabled={readonly}
          placeholder={
            typeof placeholder === "string" ? placeholder : undefined
          }
          onChange={(event) => commit(event.target.value)}
        />
        {failure && (failure.kind === "load" || !readonly) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setFailure(null);
              if (failure.kind === "load") setLoadAttempt((attempt) => attempt + 1);
            }}
          >
            Retry rich text
          </Button>
        )}
      </ClearableFieldGroup>
    );
  }

  const { MDXEditor } = mdx;
  const editor = (
    <MDXEditor
      ref={editorRef}
      markdown={value}
      readOnly={readonly}
      placeholder={placeholder}
      plugins={plugins}
      className={cn(
        "clicky-mdx-editor-field",
        readonly && "clicky-mdx-editor-field-readonly",
        fullHeight && FULL_HEIGHT_ROOT_CLASS,
        className,
      )}
      contentEditableClassName={cn(
        "clicky-mdx-editor-content",
        fullHeight ? "min-h-full" : EDITOR_MIN_HEIGHT_CLASS[size],
        contentClassName,
      )}
      onChange={commit}
    />
  );
  return (
    <ClearableFieldGroup clearable={clearable === true && !readonly && value !== ""} {...(onClear ? { onClear } : {})} {...(clearLabel ? { clearLabel } : {})}>
      <div
        id={id}
        data-jsf-input
        {...(fullHeight ? { "data-full-height": true } : {})}
        className={cn("min-w-0", fullHeight && "flex h-full min-h-0 flex-col")}
      >
        {wrapEditor ? wrapEditor(editor) : editor}
      </div>
    </ClearableFieldGroup>
  );
});
