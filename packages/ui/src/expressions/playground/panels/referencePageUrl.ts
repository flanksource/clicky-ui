import type { ResolvedTheme } from "../../../hooks/use-theme";

/**
 * The URL of a reference page in its embedded form: `embed` asks the page to
 * drop its own navigation, and `theme` matches it to the playground's.
 *
 * Only the query changes. The rest stays exactly as the host wrote it, so a
 * path-relative page (`docs/cel/`) still resolves against the playground's own
 * path instead of being turned into a root path.
 */
export function referencePageUrl(url: string, theme: ResolvedTheme): string {
  const [beforeHash = "", ...hashParts] = url.split("#");
  const hash = hashParts.length ? `#${hashParts.join("#")}` : "";
  const [path = "", ...queryParts] = beforeHash.split("?");
  const params = new URLSearchParams(queryParts.join("?"));
  params.set("embed", "");
  params.set("theme", theme);
  return `${path}?${params}${hash}`;
}
