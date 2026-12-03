import { useResolvedTheme } from "../../../hooks/use-theme";
import { referencePageUrl } from "./referencePageUrl.ts";

interface ReferencePanelProps {
  /** The host's reference page for the language, e.g. its CEL function docs. */
  url: string;
  /** Accessible name of the embedded page. */
  title: string;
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
