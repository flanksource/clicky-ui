import { findPage, pageFile } from "../registry";
import { documentSourcePath } from "./catalog";

export function pageSourcePath(page: string): string {
  if (page.startsWith("document:")) return documentSourcePath(page);
  const entry = findPage(page);
  // A page this tab has not loaded is taken to be a component, the usual kind.
  return `apps/playground/src/pages/${entry?.kind === "markdown" ? pageFile(entry) : `${page}.tsx`}`;
}
