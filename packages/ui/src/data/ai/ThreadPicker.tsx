import { useCallback, useEffect, useRef, useState } from "react";
import { stripTrailingSlashes } from "../../lib/string";
import { cn } from "../../lib/utils";
import { DropdownMenu } from "../../overlay/DropdownMenu";
import { Icon } from "../Icon";
import {
  UiComment,
  UiAdd,
  UiTrash,
  UiChevronDown,
  UiPencilSimpleLine,
} from "../../icons";

/** One conversation as returned by the sessions endpoint. Only `id` is required;
 *  `title`/cost are rendered when present so the picker works against minimal
 *  backends (e.g. clicky's in-memory ThreadStore, which has no cost). */
export interface ThreadSummary {
  id: string;
  title?: string | null;
  totalCostUsd?: number | null;
  updatedAt?: string;
}

/** An injectable thread data source, for apps that load conversations through
 *  their own client (e.g. react-query) rather than a plain `${api}` fetch — and
 *  for backend-free stories/demos. When supplied it replaces the `api` calls. */
export interface ThreadSource {
  /** Returns the conversation list (re-invoked whenever the menu opens). */
  load: () => Promise<ThreadSummary[]>;
  /** Creates a durable conversation before its first message is sent. */
  create?: () => Promise<ThreadSummary>;
  /** Deletes a conversation. Omit to hide the delete affordance's effect. */
  remove?: (id: string) => Promise<void>;
  /** Renames a conversation. Omit to hide the rename affordance. */
  rename?: (id: string, title: string) => Promise<void>;
}

export type ThreadPickerProps = {
  /** Currently selected thread, or null for an unsaved/new conversation. */
  threadId: string | null;
  onSelect: (threadId: string) => void;
  onNew: () => void;
  /** Base endpoint for session CRUD. GET lists, `${api}/${id}` DELETE removes
   *  and PATCH renames. Defaults to Captain's "/api/chat/sessions". Ignored when
   *  `source` is set. */
  api?: string;
  /** Inject the thread list/delete/rename directly instead of fetching `api`. */
  source?: ThreadSource;
  /** Optional query string appended to the list request (e.g. a scope id). */
  query?: string;
  /** Changing this refetches the list, so a title the backend derived during a
   *  turn appears without reopening the menu. */
  refreshToken?: number;
  className?: string;
};

/** A dropdown to switch between, create, and delete conversation threads. The
 *  list is (re)fetched whenever the menu opens, so newly-persisted threads
 *  appear without a manual refresh. */
export function ThreadPicker({
  threadId,
  onSelect,
  onNew,
  api = "/api/chat/sessions",
  source,
  query,
  refreshToken,
  className = "",
}: ThreadPickerProps) {
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; title: string }>();
  const [renameError, setRenameError] = useState<string>();
  const loadRequest = useRef(0);
  const canRename = source ? Boolean(source.rename) : Boolean(api);

  const params = new URLSearchParams(query);
  const base = stripTrailingSlashes(api);
  const versioned = base.endsWith("/api/v1/sessions");
  if (versioned) params.set("view", "chat");
  const listApi = versioned ? base : api;
  const listUrl = params.size ? `${listApi}?${params}` : listApi;

  const fetchThreads = useCallback(async () => {
    const request = ++loadRequest.current;
    setLoading(true);
    try {
      let loaded: ThreadSummary[];
      if (source) {
        loaded = await source.load();
      } else {
        const res = await fetch(listUrl);
        if (!res.ok) throw new Error(`load failed with status ${res.status}`);
        loaded = await res.json();
      }
      if (request === loadRequest.current) setThreads(loaded);
    } catch (err) {
      console.warn("clicky-ui: failed to load threads", err);
    } finally {
      if (request === loadRequest.current) setLoading(false);
    }
  }, [source, listUrl]);

  useEffect(() => {
    void fetchThreads();
    return () => {
      loadRequest.current += 1;
    };
  }, [fetchThreads, refreshToken]);

  useEffect(() => {
    if (source || !versioned) return;
    const onTitle = (event: Event) => {
      const { id, title } = (event as CustomEvent<{ id: string; title: string }>).detail;
      setThreads((rows) => rows.map((row) => row.id === id ? { ...row, title } : row));
    };
    window.addEventListener("clicky:session-title", onTitle);
    return () => window.removeEventListener("clicky:session-title", onTitle);
  }, [versioned, source]);

  const commitRename = useCallback(async () => {
    if (!renaming) return;
    const { id, title } = renaming;
    setRenaming(undefined);
    setRenameError(undefined);
    const trimmed = title.trim();
    const previous = threads.find((t) => t.id === id)?.title ?? null;
    if (!trimmed || trimmed === previous) return;
    setThreads((prev) =>
      prev.map((t) => (t.id === id ? { ...t, title: trimmed } : t)),
    );
    try {
      if (source) {
        await source.rename?.(id, trimmed);
      } else {
        const res = await fetch(`${listApi}/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: trimmed }),
        });
        if (!res.ok) throw new Error(`rename failed with status ${res.status}`);
        if (versioned) {
          const saved: ThreadSummary = await res.json();
          setThreads((rows) => rows.map((row) => row.id === id ? { ...row, title: saved.title ?? null } : row));
        }
      }
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : String(err));
      setThreads((prev) =>
        prev.map((t) => (t.id === id && t.title === trimmed ? { ...t, title: previous } : t)),
      );
    }
  }, [listApi, renaming, source, threads, versioned]);

  const handleDelete = useCallback(
    async (id: string) => {
      try {
        if (source) {
          await source.remove?.(id);
        } else {
          await fetch(`${listApi}/${id}`, { method: "DELETE" });
        }
        setThreads((prev) => prev.filter((t) => t.id !== id));
        if (id === threadId) onNew();
      } catch (err) {
        console.warn("clicky-ui: failed to delete thread", err);
      }
    },
    [source, listApi, threadId, onNew],
  );

  const current = threads.find((t) => t.id === threadId);
  const label = current?.title || "New Chat";

  return (
    <DropdownMenu
      align="left"
      className={className}
      onOpenChange={(open) => {
        if (open) void fetchThreads();
      }}
      menuClassName="min-w-[220px] max-w-[320px] max-h-72 overflow-y-auto"
      trigger={
        <button
          type="button"
          className="flex max-w-[200px] items-center gap-1 truncate rounded px-2 py-1 text-sm font-medium hover:bg-muted"
        >
          <Icon icon={UiComment} className="size-3.5 shrink-0" />
          <span className="truncate">{label}</span>
          <Icon icon={UiChevronDown} className="size-3 shrink-0 opacity-50" />
        </button>
      }
    >
      {(closeMenu) => (
        <div className="py-1">
          {renameError && <div role="alert" className="px-3 text-xs text-destructive">{renameError}</div>}
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-popover-foreground hover:bg-accent"
            onClick={() => {
              onNew();
              closeMenu();
            }}
          >
            <Icon icon={UiAdd} className="size-3" /> New Chat
          </button>
          <div className="my-1 border-t border-border" />
          {loading && threads.length === 0 && (
            <div className="px-3 py-1.5 text-xs text-muted-foreground">
              Loading…
            </div>
          )}
          {threads.length === 0 && !loading && (
            <div className="px-3 py-1.5 text-xs text-muted-foreground">
              No previous conversations
            </div>
          )}
          {threads.map((t) => (
            <div
              key={t.id}
              className={cn(
                "group/thread flex w-full items-center gap-1 px-1 py-0.5 text-left text-xs hover:bg-accent",
                t.id === threadId && "font-semibold",
              )}
            >
              {renaming?.id === t.id ? (
                <div className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1">
                  <Icon icon={UiComment} className="size-3 shrink-0" />
                  <input
                    autoFocus
                    aria-label="Conversation title"
                    className="min-w-0 flex-1 rounded border border-border bg-background px-1 py-0.5 text-xs"
                    value={renaming.title}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      setRenaming({ id: t.id, title: e.target.value })
                    }
                    onBlur={() => setRenaming(undefined)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Enter") void commitRename();
                      if (e.key === "Escape") setRenaming(undefined);
                    }}
                  />
                  {t.totalCostUsd != null && t.totalCostUsd > 0 && (
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      ${t.totalCostUsd.toFixed(2)}
                    </span>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left"
                  onClick={() => {
                    onSelect(t.id);
                    closeMenu();
                  }}
                >
                  <Icon icon={UiComment} className="size-3 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{t.title || "Untitled"}</span>
                  {t.totalCostUsd != null && t.totalCostUsd > 0 && (
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      ${t.totalCostUsd.toFixed(2)}
                    </span>
                  )}
                </button>
              )}
              {canRename && renaming?.id !== t.id && (
                <button
                  type="button"
                  aria-label="Rename conversation"
                  className="shrink-0 rounded p-0.5 text-muted-foreground opacity-0 hover:text-foreground group-hover/thread:opacity-100 [@media(hover:none)]:opacity-100"
                  onClick={() => {
                    setRenaming({ id: t.id, title: t.title ?? "" });
                  }}
                >
                  <Icon icon={UiPencilSimpleLine} className="size-3" />
                </button>
              )}
              <button
                type="button"
                aria-label="Delete conversation"
                className="shrink-0 rounded p-0.5 text-muted-foreground opacity-0 hover:text-destructive group-hover/thread:opacity-100 [@media(hover:none)]:opacity-100"
                onClick={() => void handleDelete(t.id)}
              >
                <Icon icon={UiTrash} className="size-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </DropdownMenu>
  );
}
