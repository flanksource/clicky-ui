import { useEffect, useState } from "react";
import { WORKSPACE_FILES_EVENT } from "../navigation/refresh";
import type { WorkspaceFileEvent, WorkspaceFilesDetail } from "../navigation/workspace-files";
import { GAVEL_ROUTE } from "../routes";
import type { DocumentRepository } from "./types";

const FIRST_RETRY_MS = 5000;
const LAST_RETRY_MS = 300_000;

function announce(repositoryId: string, events: WorkspaceFileEvent[]) {
  window.dispatchEvent(new CustomEvent<WorkspaceFilesDetail>(WORKSPACE_FILES_EVENT, { detail: { repositoryId, events } }));
}

/**
 * One repository's event stream, closed while the tab is hidden so that hidden
 * tabs do not use up the browser's few connections per origin. After any gap
 * the listings may be out of date, so reconnecting asks for a rescan.
 */
function follow({ id, root }: DocumentRepository, report: (available: boolean) => void): () => void {
  let source: EventSource | undefined;
  let retry: number | undefined;
  let delay = FIRST_RETRY_MS;
  let missed = false;
  const close = () => {
    window.clearTimeout(retry);
    source?.close();
    source = undefined;
  };
  const open = () => {
    source = new EventSource(`${GAVEL_ROUTE}/api/workspace/events?${new URLSearchParams({ root })}`);
    source.onopen = () => {
      delay = FIRST_RETRY_MS;
      report(true);
      if (missed) announce(id, [{ path: "", op: "rescan" }]);
      missed = false;
    };
    // A server without this route fails for good, and EventSource's own retry is too eager for one that is down.
    source.onerror = () => {
      close();
      missed = true;
      report(false);
      retry = window.setTimeout(open, delay);
      delay = Math.min(delay * 2, LAST_RETRY_MS);
    };
    source.addEventListener("workspace-files", (event) => {
      report(true);
      announce(id, (JSON.parse((event as MessageEvent<string>).data) as { events: WorkspaceFileEvent[] }).events);
    });
    source.addEventListener("workspace-files-error", () => report(false));
  };
  const visibility = () => {
    close();
    if (document.visibilityState === "hidden") missed = true;
    else open();
  };
  if (document.visibilityState !== "hidden") open();
  document.addEventListener("visibilitychange", visibility);
  return () => {
    document.removeEventListener("visibilitychange", visibility);
    close();
  };
}

/** Announces file changes in every repository; returns whether any of them cannot be watched. */
export function useWorkspaceFileEvents(repositories: readonly DocumentRepository[]): boolean {
  const [unavailable, setUnavailable] = useState<ReadonlySet<string>>(new Set<string>());
  // Folder settings change the repository objects without changing what has to be watched.
  const watched = repositories.map(({ id, root }) => `${id}\n${root}`).join("\n\n");
  useEffect(() => {
    setUnavailable(new Set());
    const stops = repositories.map((repository) =>
      follow(repository, (available) =>
        setUnavailable((current) => {
          if (current.has(repository.id) !== available) return current;
          const next = new Set(current);
          if (available) next.delete(repository.id);
          else next.add(repository.id);
          return next;
        }),
      ),
    );
    return () => {
      for (const stop of stops) stop();
    };
  }, [watched]);
  return unavailable.size > 0;
}
