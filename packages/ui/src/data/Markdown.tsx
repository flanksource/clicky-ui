import {
  cloneElement,
  isValidElement,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type CSSProperties,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "../lib/utils";
import { ConfirmDialog } from "../overlay/ConfirmDialog";
import { useRouter } from "../rpc/router";
import { Callout, type CalloutProps } from "./Callout";
import { CodeBlock } from "./CodeBlock";
import { DELIMITED_LANGUAGES, parseDelimited } from "./delimited";
import { rehypeSourceBlocks, sourceAttributes, type SourceAttributes } from "./markdown-source-blocks";
import { rehypeDocumentUrls } from "./markdown-urls";

export type MarkdownProps = {
  /** Resolve sanitized document links and images relative to a host-owned source location. */
  resolveUrl?: ((url: string, kind: "link" | "image") => string) | undefined;
  /** Markdown source text. */
  text: string;
  /** Classes applied to the rendered markdown wrapper. */
  className?: string;
  /**
   * Render `<CalloutBox …>` authored inline in the markdown as a
   * {@link Callout}.
   *
   * Off by default. It admits exactly one extra tag with exactly the callout's
   * own attributes — no other markup in `text` becomes live — so it is safe to
   * turn on wherever callouts are wanted.
   */
  callouts?: boolean | undefined;
  /**
   * Stamp each top-level block with `data-source-start` / `data-source-end`, the
   * 1-based line range of `text` it renders, so a host can anchor annotations
   * to source lines. The document renders as one static block (no streaming),
   * which keeps the line numbers absolute; Streamdown's default sanitising
   * stays in place. Cannot be combined with `callouts`.
   */
  sourceBlocks?: boolean | undefined;
};

// Streamdown routes a fenced code block to the `code` override with a `data-block`
// marker (injected by its default `pre` handler); inline code arrives without it.
type MarkdownCodeProps = SourceAttributes & {
  className?: string;
  children?: ReactNode;
  "data-block"?: string;
};

// Every override also receives the source `node`, which is not a DOM attribute —
// each one drops it rather than spreading it onto the element. `style` carries
// the per-column alignment GFM puts on table cells. `data-source-*` is the one
// pair of extra attributes forwarded, so `sourceBlocks` anchors survive.
type MarkdownElementProps = SourceAttributes & {
  className?: string;
  children?: ReactNode;
  style?: CSSProperties;
  node?: unknown;
};

type MarkdownHeadingTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
type MarkdownHeadingProps = HTMLAttributes<HTMLHeadingElement> & { node?: unknown };

const headingClasses: Record<MarkdownHeadingTag, string> = {
  h1: "mt-4 mb-2 text-lg font-semibold",
  h2: "mt-3 mb-1.5 text-base font-semibold",
  h3: "mt-3 mb-1 text-sm font-semibold",
  h4: "mt-2 mb-1 text-sm font-semibold",
  h5: "mt-2 mb-1 text-sm font-medium",
  h6: "mt-2 mb-1 text-sm font-medium",
};

function MarkdownHeading({
  as: Tag,
  className,
  children,
  node: _node,
  ...props
}: MarkdownHeadingProps & { as: MarkdownHeadingTag }) {
  return (
    <Tag
      className={cn(headingClasses[Tag], className)}
      data-streamdown={`heading-${Tag.slice(1)}`}
      {...props}
    >
      {children}
    </Tag>
  );
}

type StreamdownComponent = ComponentType<{
  children: string;
  className?: string | undefined;
  parseIncompleteMarkdown?: boolean | undefined;
  // "static" parses the whole document as one block instead of streaming it in
  // blocks, so hast positions are relative to the document.
  mode?: "static" | "streaming" | undefined;
  rehypePlugins?: readonly unknown[] | undefined;
  // Tag name -> the attribute names it may carry. Streamdown drops every other
  // raw tag, so this is an allowlist rather than raw-HTML passthrough.
  allowedTags?: Record<string, string[]> | undefined;
  components?: {
    pre?: ComponentType<{ children?: ReactNode; node?: unknown } & SourceAttributes>;
    p?: ComponentType<MarkdownElementProps>;
    blockquote?: ComponentType<MarkdownElementProps>;
    hr?: ComponentType<MarkdownElementProps>;
    h1?: ComponentType<MarkdownHeadingProps>;
    h2?: ComponentType<MarkdownHeadingProps>;
    h3?: ComponentType<MarkdownHeadingProps>;
    h4?: ComponentType<MarkdownHeadingProps>;
    h5?: ComponentType<MarkdownHeadingProps>;
    h6?: ComponentType<MarkdownHeadingProps>;
    a?: ComponentType<MarkdownLinkProps>;
    img?: ComponentType<MarkdownImageProps>;
    code?: ComponentType<MarkdownCodeProps>;
    ul?: ComponentType<MarkdownElementProps>;
    ol?: ComponentType<MarkdownElementProps>;
    table?: ComponentType<MarkdownElementProps>;
    thead?: ComponentType<MarkdownElementProps>;
    tbody?: ComponentType<MarkdownElementProps>;
    th?: ComponentType<MarkdownElementProps>;
    td?: ComponentType<MarkdownElementProps>;
    // Streamdown lowercases every tag name, so an authored `<CalloutBox>`
    // arrives here as `calloutbox`.
    calloutbox?: ComponentType<CalloutProps & { node?: unknown }>;
  };
}>;

type StreamdownModule = {
  Streamdown: StreamdownComponent;
  /** Streamdown's own raw -> sanitize -> harden rehype chain, in that order. */
  defaultRehypePlugins: Record<string, unknown>;
};

let loadPromise: Promise<StreamdownModule | null> | null = null;

// Streamdown is an optional peer dependency (like marked/shiki). It is loaded on
// demand so the core library does not force it on consumers; while it loads (or
// if it is absent) we fall back to preformatted text.
function loadStreamdown(): Promise<StreamdownModule | null> {
  if (!loadPromise) {
    loadPromise = import("streamdown")
      .then((m) => ({
        Streamdown: m.Streamdown as unknown as StreamdownComponent,
        defaultRehypePlugins: m.defaultRehypePlugins,
      }))
      .catch((err) => {
        console.warn("clicky-ui: streamdown not available; rendering markdown as plain text", err);
        return null;
      });
  }
  return loadPromise;
}

function nodeText(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement(node)) return nodeText((node.props as { children?: ReactNode }).children);
  return "";
}

// Render fenced code blocks with the library's theme-aware CodeBlock instead of
// Streamdown's built-in block, whose Shiki `<pre>` keeps a light background that
// clashes with the app theme (a white code body inside the dark block chrome).
// Inline code keeps Streamdown's default inline styling.
function MarkdownCode({ className, children, ...rest }: MarkdownCodeProps) {
  if (!("data-block" in rest)) {
    return (
      <code className={cn("rounded bg-muted px-1.5 py-0.5 font-mono text-sm", className)}>
        {children}
      </code>
    );
  }
  const language = /language-([\w-]+)/.exec(className ?? "")?.[1];
  const source = nodeText(children).replace(/\n$/, "");
  const delimiter = language ? DELIMITED_LANGUAGES[language.toLowerCase()] : undefined;
  const block = delimiter ? (
    <MarkdownDelimitedTable source={source} delimiter={delimiter} />
  ) : (
    <CodeBlock
      source={source}
      language={language}
      className="not-prose my-4"
      copyable
      downloadable
      themeToggle
    />
  );
  const anchors = sourceAttributes(rest);
  return Object.keys(anchors).length > 0 ? <div {...anchors}>{block}</div> : block;
}

// A ```csv / ```tsv fence: the first row is the header, short rows are padded
// to the widest row, and it is styled like a GFM table.
function MarkdownDelimitedTable({ source, delimiter }: { source: string; delimiter: string }) {
  const [header = [], ...body] = parseDelimited(source, delimiter);
  const columns = Array.from({ length: Math.max(header.length, ...body.map((row) => row.length)) }, (_, index) => index);
  return (
    <MarkdownTable>
      <MarkdownTableHead>
        <tr>
          {columns.map((index) => (
            <MarkdownTableHeaderCell key={index}>{header[index] ?? ""}</MarkdownTableHeaderCell>
          ))}
        </tr>
      </MarkdownTableHead>
      <MarkdownTableBody>
        {body.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {columns.map((index) => (
              <MarkdownTableCell key={index}>{row[index] ?? ""}</MarkdownTableCell>
            ))}
          </tr>
        ))}
      </MarkdownTableBody>
    </MarkdownTable>
  );
}

// Streamdown's default `pre` unwraps to its `code` child, marking it as a block.
// The source range is stamped on the `pre`, so it is carried over to that child.
function MarkdownPre({ children, ...props }: { children?: ReactNode; node?: unknown } & SourceAttributes) {
  return isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
        "data-block": "true",
        ...sourceAttributes(props),
      })
    : children;
}

// Streamdown indents nested lists with `[li_&]:pl-6`, an arbitrary-variant class
// that only compiles if the consumer's Tailwind happens to scan streamdown's
// dist — otherwise every level renders flush left. Own the list styling here so
// the marker and the indent ship from this library's own source. Markers sit
// outside the padding so each level steps in cleanly. Task lists drop both: the
// checkbox is the marker.
function MarkdownList({ className, children, ...props }: MarkdownElementProps) {
  const isTaskList = className?.includes("contains-task-list");
  return (
    <ul
      className={cn("whitespace-normal", isTaskList ? "list-none pl-0" : "list-disc pl-6", className)}
      {...sourceAttributes(props)}
    >
      {children}
    </ul>
  );
}

function MarkdownOrderedList({ className, children, ...props }: MarkdownElementProps) {
  return (
    <ol className={cn("list-decimal whitespace-normal pl-6", className)} {...sourceAttributes(props)}>
      {children}
    </ol>
  );
}

// Streamdown wraps tables in a `bg-sidebar` card with its own copy/download/
// fullscreen chrome — a dark navy box around a light table under this library's
// tokens — and puts the header shading behind `bg-muted/80`, an opacity-modifier
// class the consumer's Tailwind never sees. Own the whole table instead, styled
// like DataTable: a bordered scroll container so wide tables scroll rather than
// overflow the page.
function MarkdownTable({ className, children, ...props }: MarkdownElementProps) {
  return (
    <div
      className="not-prose my-4 max-w-full overflow-x-auto rounded-md border border-border"
      {...sourceAttributes(props)}
    >
      <table className={cn("w-max min-w-full table-auto text-left text-sm", className)}>
        {children}
      </table>
    </div>
  );
}

function MarkdownTableHead({ className, children }: MarkdownElementProps) {
  return <thead className={cn("border-b border-border bg-muted", className)}>{children}</thead>;
}

function MarkdownTableBody({ className, children }: MarkdownElementProps) {
  return <tbody className={cn("divide-y divide-border", className)}>{children}</tbody>;
}

// `style` holds the column alignment from the delimiter row, so it must survive.
function MarkdownTableHeaderCell({ className, style, children }: MarkdownElementProps) {
  return (
    <th
      className={cn("whitespace-nowrap px-density-3 py-density-2 font-semibold", className)}
      style={style}
    >
      {children}
    </th>
  );
}

function MarkdownTableCell({ className, style, children }: MarkdownElementProps) {
  return (
    <td className={cn("px-density-3 py-density-2 align-top", className)} style={style}>
      {children}
    </td>
  );
}

type MarkdownLinkProps = MarkdownElementProps & { href?: string; title?: string };
type MarkdownImageProps = MarkdownElementProps & { width?: number; height?: number; src?: string; alt?: string; title?: string };
function MarkdownImage({ src, width, height, alt, title, className, ...props }: MarkdownImageProps) {
  return <img src={src} width={width} height={height} alt={alt ?? ""} title={title} className={className} loading="lazy" {...sourceAttributes(props)} />;
}

// Streamdown renders every link as a button behind an "Open external link?"
// prompt that always opens a new tab, so an in-app link such as `/connections`
// left the app. Root-relative links route through the host's RouterAdapter and
// hash links scroll in place; only external links keep the confirm prompt.
function MarkdownLink({ href, title, className, children }: MarkdownLinkProps) {
  const { renderLink } = useRouter();
  const [confirming, setConfirming] = useState(false);
  const linkClass = cn("wrap-anywhere font-medium text-primary underline", className);

  if (!href) return <span className={className}>{children}</span>;
  if (href.startsWith("#")) {
    return (
      <a href={href} title={title} className={linkClass}>
        {children}
      </a>
    );
  }
  if (href.startsWith("/") && !href.startsWith("//")) {
    return renderLink({ to: href, className: linkClass, children, ...(title ? { title } : {}) });
  }
  return (
    <>
      <a
        href={href}
        title={title}
        target="_blank"
        rel="noopener noreferrer"
        className={linkClass}
        onClick={(event) => {
          event.preventDefault();
          setConfirming(true);
        }}
      >
        {children}
      </a>
      <ConfirmDialog
        open={confirming}
        title="Open external link?"
        message={<code className="break-all font-mono text-sm">{href}</code>}
        confirmLabel="Open link"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          window.open(href, "_blank", "noopener,noreferrer");
        }}
      />
    </>
  );
}

const markdownComponents = {
  h1: (props: MarkdownHeadingProps) => <MarkdownHeading as="h1" {...props} />,
  h2: (props: MarkdownHeadingProps) => <MarkdownHeading as="h2" {...props} />,
  h3: (props: MarkdownHeadingProps) => <MarkdownHeading as="h3" {...props} />,
  h4: (props: MarkdownHeadingProps) => <MarkdownHeading as="h4" {...props} />,
  h5: (props: MarkdownHeadingProps) => <MarkdownHeading as="h5" {...props} />,
  h6: (props: MarkdownHeadingProps) => <MarkdownHeading as="h6" {...props} />,
  a: MarkdownLink,
  img: MarkdownImage,
  pre: MarkdownPre,
  code: MarkdownCode,
  ul: MarkdownList,
  ol: MarkdownOrderedList,
  table: MarkdownTable,
  thead: MarkdownTableHead,
  tbody: MarkdownTableBody,
  th: MarkdownTableHeaderCell,
  td: MarkdownTableCell,
};

// The tag arrives lowercased with every attribute as a string, and carries the
// source hast node too — listing the props drops that rather than spreading it
// onto the element.
function MarkdownCallout({ badge, children, className, emphasis, icon, label, source, title, variant }: CalloutProps) {
  return (
    <Callout
      badge={badge}
      className={className}
      emphasis={emphasis}
      icon={icon}
      label={label}
      source={source}
      title={title}
      variant={variant}
    >
      {children}
    </Callout>
  );
}

const calloutComponents = { ...markdownComponents, calloutbox: MarkdownCallout };

const CALLOUT_ALLOWED_TAGS = {
  calloutbox: ["variant", "label", "badge", "source", "icon", "emphasis", "title"],
};

/** Renders markdown with Streamdown, which is purpose-built for streaming LLM
 *  output (it gracefully handles incomplete markdown mid-stream). Fenced code
 *  blocks render via the library CodeBlock, and lists and tables are styled
 *  here rather than by Streamdown. Falls back to preformatted text until
 *  Streamdown loads or when it is not installed. */
export function Markdown({ text, className, callouts = false, sourceBlocks = false, resolveUrl }: MarkdownProps) {
  if (sourceBlocks && callouts) {
    throw new Error(
      "Markdown: sourceBlocks and callouts cannot be combined; callouts replaces the sanitiser schema that sourceBlocks keeps",
    );
  }
  if (resolveUrl && callouts) throw new Error("Markdown: resolveUrl and callouts cannot be combined because callouts owns the sanitizer chain");
  const [streamdown, setStreamdown] = useState<StreamdownModule | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadStreamdown().then((loaded) => {
      if (!cancelled) setStreamdown(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Streamdown's own chain (raw, sanitize, harden) followed by the stamping
  // plugin. Appending, rather than replacing, keeps the document sanitised, and
  // running last lets the attributes survive the sanitiser.
  const sourceRehypePlugins = useMemo(() => {
    if (!streamdown) return undefined;
    const { raw, sanitize, harden } = streamdown.defaultRehypePlugins;
    if (!raw || !sanitize || !harden) throw new Error("Streamdown must provide its raw, sanitize and harden plugins");
    return [raw, sanitize, ...(resolveUrl ? [rehypeDocumentUrls(resolveUrl)] : []), harden, ...(sourceBlocks ? [rehypeSourceBlocks] : [])];
  }, [streamdown, sourceBlocks, resolveUrl]);

  if (!streamdown) {
    return <pre className={cn("whitespace-pre-wrap text-sm", className)}>{text}</pre>;
  }
  const { Streamdown } = streamdown;

  return (
    <div className={cn("prose prose-sm max-w-none dark:prose-invert", className)}>
      {sourceBlocks ? (
        <Streamdown mode="static" components={markdownComponents} rehypePlugins={sourceRehypePlugins}>
          {text}
        </Streamdown>
      ) : (
        <Streamdown
          parseIncompleteMarkdown
          components={callouts ? calloutComponents : markdownComponents}
          {...(resolveUrl ? { rehypePlugins: sourceRehypePlugins } : {})}
          allowedTags={callouts ? CALLOUT_ALLOWED_TAGS : undefined}
        >
          {text}
        </Streamdown>
      )}
    </div>
  );
}
