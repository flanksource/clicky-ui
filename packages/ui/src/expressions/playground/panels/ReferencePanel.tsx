import { useResolvedTheme, type ResolvedTheme } from "../../../hooks/use-theme";

interface ReferencePanelProps {
  /** The host's reference page for the language, e.g. its CEL function docs. */
  url: string;
  /** Accessible name of the embedded page. */
  title: string;
}

// Resolves a relative host URL without a document, then drops this origin again.
const RELATIVE_BASE = "http://relative.invalid";

/**
 * The URL of a reference page in its embedded form: `embed` asks the page to
 * drop its own navigation, and `theme` matches it to the playground's.
 */
export function referencePageUrl(url: string, theme: ResolvedTheme): string {
  const parsed = new URL(url, RELATIVE_BASE);
  parsed.searchParams.set("embed", "");
  parsed.searchParams.set("theme", theme);
  const out = parsed.toString();
  return parsed.origin === RELATIVE_BASE ? out.slice(RELATIVE_BASE.length) : out;
}

/**
 * Shows a host's function reference in place of the generated catalogue table.
 *
 * A host with its own documentation of the languages (prose, examples and the
 * functions it registers on top of gomplate's) supplies a page; the page keeps
 * its own highlighting and in-page anchors because it is shown as served.
 */
export function ReferencePanel({ url, title }: ReferencePanelProps) {
  const theme = useResolvedTheme();
  return (
    <iframe
      key={theme}
      src={referencePageUrl(url, theme)}
      title={title}
      className="h-full w-full border-0 bg-background"
    />
  );
}
