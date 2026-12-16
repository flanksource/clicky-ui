import { useEffect, useMemo, useState, type ReactNode } from "react";
import { cn } from "../lib/utils";
import { useResolvedTheme, type ResolvedTheme } from "../hooks/use-theme";
import { CodeBlockActions } from "./code-block-actions";
import { CodeDiff } from "./CodeDiff";
import { JsonView } from "./JsonView";
import { highlightCode } from "./code-highlight";
import { sanitizeHtml } from "./html-utils";

export type CodeBlockProps = {
  /** Language label and highlighter hint, e.g. `json`, `tsx`, or `bash`. */
  language?: string | undefined;
  /** Raw source code to render or highlight. */
  source?: string | undefined;
  /** Trusted server-rendered highlighted HTML, sanitized before rendering. */
  highlightedHtml?: string | undefined;
  /** Classes applied to the code block shell. */
  className?: string | undefined;
  /** Default expansion depth when rendering JSON as a tree. */
  jsonDefaultOpenDepth?: number | undefined;
  /** Display format for parsed JSON values. */
  jsonFormat?: "json" | "yaml" | undefined;
  /** Render only the code — no border, background, or language header. */
  bare?: boolean | undefined;
  /** Show a copy-to-clipboard button in the header (ignored when `bare`). */
  copyable?: boolean | undefined;
  /** Show a download button in the header (ignored when `bare`). */
  downloadable?: boolean | undefined;
  /** Name of the downloaded file. Defaults to `snippet.<extension of language>`. */
  downloadFilename?: string | undefined;
  /** Show a per-block light/dark theme toggle in the header (ignored when `bare`). */
  themeToggle?: boolean | undefined;
  /** Render a language-aware diff instead of highlighting `source`. */
  diff?: { original: string; modified: string } | { unified: string } | undefined;
  /** Diff layout when `diff` is set. Defaults to `unified`. */
  diffView?: "unified" | "split" | undefined;
  /**
   * Render as a single truncated line for a table cell: no border, header, or
   * wrap, whitespace collapsed to one line, syntax-colored when highlighting
   * is available, with the collapsed source (up to 2,000 chars) in a title
   * tooltip. Only the leading 500 chars are rendered and highlighted — the
   * cell clips long before that. The full block is what a row-detail dialog
   * should show instead.
   */
  inline?: boolean | undefined;
  /** Host controls rendered in the header beside the language label, e.g. a view switch (ignored when `bare` or `inline`). */
  toolbar?: ReactNode;
};

// A captured SQL statement can run to tens of thousands of characters on one
// line; highlighting all of it for a one-line cell cost ~220 ms a statement.
const INLINE_RENDER_CHARS = 500;
const INLINE_TITLE_CHARS = 2000;

export function CodeBlock({
  language: languageProp,
  source = "",
  highlightedHtml,
  className,
  jsonDefaultOpenDepth = 2,
  jsonFormat = "json",
  bare = false,
  copyable = false,
  downloadable = false,
  downloadFilename,
  themeToggle = false,
  diff,
  diffView,
  inline = false,
  toolbar,
}: CodeBlockProps) {
  const language = (languageProp ?? "").toLowerCase().replace(/^\.+/, "");
  const chromaHtml = highlightedHtml ? sanitizeHtml(highlightedHtml) : "";
  const parsedJson = useMemo(
    () => (language === "json" ? tryParseJson(source) : JSON_PARSE_FAILED),
    [language, source],
  );
  // The block follows the global app theme by default; a per-block override
  // (set by the header toggle) wins over it and re-highlights just this block.
  const globalTheme = useResolvedTheme();
  const [themeOverride, setThemeOverride] = useState<ResolvedTheme | null>(null);
  const effectiveTheme = themeOverride ?? globalTheme;
  const [shikiHtml, setShikiHtml] = useState<string | null>(null);
  const wantsClientHighlight =
    parsedJson === JSON_PARSE_FAILED && !chromaHtml && !!language && !!source;
  const singleLine = useMemo(
    () => (inline ? source.replace(/\s+/g, " ").trim() : ""),
    [inline, source],
  );
  const highlightSource = inline ? singleLine.slice(0, INLINE_RENDER_CHARS) : source;

  useEffect(() => {
    if (!wantsClientHighlight) {
      setShikiHtml(null);
      return;
    }

    let cancelled = false;
    const theme = effectiveTheme === "dark" ? "github-dark" : "github-light";
    highlightCode(highlightSource, { lang: language, theme }).then((out) => {
      if (!cancelled) setShikiHtml(out);
    });

    return () => {
      cancelled = true;
    };
  }, [wantsClientHighlight, language, highlightSource, effectiveTheme]);

  const headerActions = (
    <CodeBlockActions
      source={source}
      language={languageProp}
      copyable={copyable}
      downloadable={downloadable}
      downloadFilename={downloadFilename}
      theme={effectiveTheme}
      {...(themeToggle
        ? { onToggleTheme: () => setThemeOverride(effectiveTheme === "dark" ? "light" : "dark") }
        : {})}
    />
  );
  // Re-scope theme tokens (shell background/border/label) to the override so an
  // overridden block stays visually coherent with its re-highlighted code.
  const overrideAttrs = { "data-theme": themeOverride ?? undefined, "data-markdown-fence": source, "data-markdown-language": language };

  if (inline) {
    const html = chromaHtml || shikiHtml;
    const title =
      singleLine.length > INLINE_TITLE_CHARS
        ? `${singleLine.slice(0, INLINE_TITLE_CHARS)}…`
        : singleLine;
    return (
      <code
        className={cn(
          "block max-w-full truncate font-mono text-xs text-foreground",
          className,
          html && "[&_pre]:inline [&_pre]:whitespace-pre [&_.chroma]:bg-transparent",
        )}
        title={title}
      >
        {html ? <span dangerouslySetInnerHTML={{ __html: html }} /> : highlightSource}
      </code>
    );
  }

  if (diff) {
    return (
      <CodeDiff
        language={languageProp}
        view={diffView}
        bare={bare}
        className={className}
        {...diff}
      />
    );
  }

  if (parsedJson !== JSON_PARSE_FAILED) {
    const tree = <JsonView data={parsedJson} format={jsonFormat} defaultOpenDepth={jsonDefaultOpenDepth} />;
    if (bare) return <div className={cn("overflow-auto text-xs", className)}>{tree}</div>;
    return (
      <div
        className={cn("overflow-hidden rounded-md border border-border bg-muted/40", className)}
        {...overrideAttrs}
      >
        <CodeBlockHeader label={jsonFormat} toolbar={toolbar} actions={headerActions} />
        <div className="overflow-auto p-3 text-xs">{tree}</div>
      </div>
    );
  }

  const xmlClasses =
    language === "xml" || language === "xslt" || language === "html"
      ? " [&_.chroma_.nt]:text-pink-700 [&_.chroma_.nt]:dark:text-pink-300 [&_.chroma_.nt]:font-semibold" +
        " [&_.chroma_.na]:text-amber-700 [&_.chroma_.na]:dark:text-amber-300" +
        " [&_.chroma_.s]:text-emerald-700 [&_.chroma_.s]:dark:text-emerald-300" +
        " [&_.chroma_.c]:text-slate-500 [&_.chroma_.c]:italic" +
        " [&_.chroma_.cp]:text-slate-500 [&_.chroma_.cp]:italic" +
        " [&_pre]:leading-relaxed"
      : "";

  const pad = bare ? undefined : "p-3";
  const body = chromaHtml ? (
    <div
      className={cn(
        "overflow-auto text-xs font-mono [&_.chroma]:bg-transparent [&_pre]:m-0 [&_pre]:whitespace-pre-wrap [&_pre]:bg-transparent" +
          xmlClasses,
        pad,
        bare && className,
      )}
      dangerouslySetInnerHTML={{ __html: chromaHtml }}
    />
  ) : shikiHtml ? (
    <div
      className={cn(
        "overflow-auto text-xs font-mono [&_pre]:m-0 [&_pre.shiki]:!bg-transparent [&_pre]:whitespace-pre-wrap",
        pad,
        bare && className,
      )}
      dangerouslySetInnerHTML={{ __html: shikiHtml }}
    />
  ) : (
    <pre
      className={cn(
        "overflow-auto whitespace-pre-wrap break-words text-xs font-mono text-foreground",
        pad,
        bare && className,
      )}
    >
      {source}
    </pre>
  );

  if (bare) return body;
  return (
    <div
      className={cn("overflow-hidden rounded-md border border-border bg-muted/40", className)}
      {...overrideAttrs}
    >
      <CodeBlockHeader label={languageProp || "text"} toolbar={toolbar} actions={headerActions} />
      {body}
    </div>
  );
}

function CodeBlockHeader({ label, toolbar, actions }: { label: string; toolbar?: ReactNode; actions: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
      <span className="flex min-w-0 items-center gap-2">
        <span className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</span>
        {toolbar}
      </span>
      {actions}
    </div>
  );
}

const JSON_PARSE_FAILED: unique symbol = Symbol("json-parse-failed");

function tryParseJson(source: string): unknown | typeof JSON_PARSE_FAILED {
  const trimmed = source.trim();
  if (!trimmed) return JSON_PARSE_FAILED;
  try {
    return JSON.parse(trimmed);
  } catch {
    return JSON_PARSE_FAILED;
  }
}
