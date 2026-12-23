import { useEffect, useState } from "react";
import {
  ActionError,
  CommandPalette,
  type CommandItem,
} from "@flanksource/clicky-ui";
import { asError } from "../api";
import { fetchNavigation } from "./api";
import { searchItems } from "./search";
import { useDebouncedRequest } from "./useDebouncedRequest";

const SEARCH_DEBOUNCE_MS = 200;
const GROUPS = [
  { scope: "pages", heading: "Pages", failure: "Page search failed" },
  { scope: "documents", heading: "Documents", failure: "Document search failed" },
] as const;
type Scope = (typeof GROUPS)[number]["scope"];
type Outcome = { items: CommandItem[] } | { error: Error };
type Results = { query: string } & Partial<Record<Scope, Outcome>>;

export function ArtifactSearch({
  onNavigate,
}: {
  onNavigate: (slug: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Results>({ query: "" });
  useEffect(() => {
    if (open) window.__REACT_GRAB__?.deactivate();
  }, [open]);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("playground-search", show);
    return () => window.removeEventListener("playground-search", show);
  }, []);
  // Documents can take far longer than pages, so each group is asked for and shown on its own.
  useDebouncedRequest({
    query: query.trim(),
    delay: SEARCH_DEBOUNCE_MS,
    rerunKey: String(open),
    run: (q, signal) => {
      setResults({ query: q });
      if (!open || !q) return;
      for (const { scope } of GROUPS) {
        const arrived = (outcome: Outcome) => {
          if (!signal.aborted) setResults((current) => ({ ...current, [scope]: outcome }));
        };
        void fetchNavigation({ node: "", sort: "none", filters: [], age: "all", q, scope }, signal).then(
          (response) => arrived({ items: searchItems(response.children) }),
          (cause: unknown) => arrived({ error: asError(cause) }),
        );
      }
    },
  });
  // Answers for any other query than the one in the box are not shown.
  const shown: Partial<Record<Scope, Outcome>> = results.query === query.trim() ? results : {};
  const groups = GROUPS.map(({ scope, heading }) => {
    const outcome = shown[scope];
    return { id: scope, heading, items: outcome && "items" in outcome ? outcome.items : [] };
  });
  const failures = GROUPS.flatMap(({ scope, failure }) => {
    const outcome = shown[scope];
    return outcome && "error" in outcome ? [{ scope, title: failure, error: outcome.error }] : [];
  });
  return (
    <CommandPalette
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
      ariaLabel="Search artifacts"
      placeholder="Search pages, documents, and external captures…"
      query={query}
      onQueryChange={setQuery}
      groups={groups}
      filter={false}
      loading={open && Boolean(query.trim()) && GROUPS.some(({ scope }) => !shown[scope])}
      emptyState={!query.trim() ? "Type to search all artifacts" : failures.length ? "Nothing to show" : "No artifacts found"}
      {...(failures.length ? { footer: failures.map(({ scope, title, error }) => <ActionError key={scope} title={title} error={error} />) } : {})}
      onSelect={({ item }) => onNavigate(item.id)}
    />
  );
}
