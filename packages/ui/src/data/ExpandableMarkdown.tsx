import { useState } from "react";
import { cn } from "../lib/utils";
import { UiChevronDown, UiChevronRight } from "../icons";
import { Markdown } from "./Markdown";

export type ExpandableMarkdownProps = {
  /** Markdown source. Collapsed, it shows as one plain-text line. */
  text: string;
  /** Tone and typography classes (for example a warning text colour), applied to both states. */
  className?: string | undefined;
  /** Accessible name of the toggle while collapsed. */
  expandLabel?: string | undefined;
  /** Accessible name of the toggle while expanded. */
  collapseLabel?: string | undefined;
};

// Keep the prose plugin from repainting the tone: its body, bold, bullet and
// code colours all resolve to the wrapper's text colour instead.
const INHERIT_TONE = [
  "[--tw-prose-body:currentColor]",
  "[--tw-prose-bold:currentColor]",
  "[--tw-prose-bullets:currentColor]",
  "[--tw-prose-code:currentColor]",
  "[--tw-prose-invert-body:currentColor]",
  "[--tw-prose-invert-bold:currentColor]",
  "[--tw-prose-invert-bullets:currentColor]",
  "[--tw-prose-invert-code:currentColor]",
].join(" ");

// The collapsed line reads as text, not as markup: emphasis markers and code
// ticks are dropped and every line break becomes a space.
function previewLine(text: string): string {
  return text.replace(/\*\*|`/g, "").replace(/\s+/g, " ").trim();
}

/**
 * A long markdown message held to one line until asked for: a chevron toggles
 * between the truncated line and the full text rendered as markdown, scrolling
 * inside a bounded height so it never takes over the screen.
 */
export function ExpandableMarkdown({
  text,
  className,
  expandLabel = "Show full text",
  collapseLabel = "Collapse text",
}: ExpandableMarkdownProps) {
  const [open, setOpen] = useState(false);
  const Chevron = open ? UiChevronDown : UiChevronRight;
  return (
    <div data-testid="expandable-markdown-root" className={cn("min-w-0", className)}>
      <div className="flex min-w-0 items-start gap-1">
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? collapseLabel : expandLabel}
          title={open ? collapseLabel : expandLabel}
          onClick={() => setOpen((value) => !value)}
          className="inline-flex size-5 shrink-0 items-center justify-center rounded hover:bg-muted/60"
        >
          <Chevron className="size-3.5" />
        </button>
        {open ? (
          <div
            data-testid="expandable-markdown-body"
            className="max-h-[min(20rem,45dvh)] min-w-0 flex-1 overflow-y-auto overscroll-contain"
          >
            <Markdown text={text} className={cn("text-inherit", INHERIT_TONE)} />
          </div>
        ) : (
          <span data-testid="expandable-markdown-preview" className="min-w-0 flex-1 truncate leading-5">
            {previewLine(text)}
          </span>
        )}
      </div>
    </div>
  );
}
