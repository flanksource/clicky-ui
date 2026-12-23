import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useQuery } from "@tanstack/react-query";
import {
  DEFAULT_COMMENT_STATUSES,
  DOCUMENT_ANCHOR,
  type Comment,
  type CommentAuthor,
  type CommentConfig,
  type CommentCreateInput,
  type CommentRating,
  type CommentReplyInput,
} from "@flanksource/clicky-ui/comments";
import { QUOTE_PREFIX, parseQuoteAnchor, resolveQuote, sourceBlockOf } from "@flanksource/clicky-ui/file-findings";

import type { AgentSessionRuntime, SessionAgentTarget } from "../../plugins/agent-session-store";
import type {
  CommentElementCaptureContext,
  CommentElementContext,
  CommentScreenshotCapture,
} from "../../plugins/comments-model";
import type {
  StoredComment,
  StoredPromptRun,
  StoredStyleEdit,
} from "../../plugins/comments-store";
import { overlayLabel, resolveAnchor } from "./dom-anchor";
import { MARKDOWN_ROOT } from "./markdown-anchor";
import { captureElementContext, captureElementHtml } from "../../../../packages/ui/src/comments/gavel/element-context";
import { captureScreenshot } from "./screenshot";

import { errorMessage, jsonBody, requestJson } from "../api";
import { pageSourcePath } from "../documents/review-target";
import { FEEDBACK_UPDATED_EVENT } from "../navigation/refresh";
import { usePageReload } from "../page-reload";
import { queryClient, useQueryError } from "../query-client";
import { reportEditError } from "../visual-edit/edit-state";
import { COMMENTS_KEY, commentListQuery, upsertComment } from "./comments-query";
import { COMMENTS_ROUTE, SOURCES_ROUTE } from "../routes";

/**
 * The element a new comment captures. A quote anchor (words selected in a
 * FileReview) captures the rendered block holding them, so the store gets
 * that block's usual css and markdown locators.
 */
export function anchorTarget(content: Element, anchor: string): Element | null {
  if (!anchor.startsWith(QUOTE_PREFIX)) return resolveAnchor(content, anchor);
  const scope = content.matches(MARKDOWN_ROOT) ? content : content.querySelector(MARKDOWN_ROOT);
  const range = scope && resolveQuote(scope, parseQuoteAnchor(anchor));
  return range ? sourceBlockOf(range.startContainer) : null;
}

/** The playground is single-user and local; there is no identity to look up. */
export const PLAYGROUND_COMMENT_AUTHOR = {
  name: "You",
  kind: "user",
} as const;

/**
 * Who a thread can be handed to. Agent names match the `author.name` the
 * copied instructions tell each agent to use, so an agent acknowledging its own
 * hand-off is recognised as the assignee rather than as a competing claim.
 */
export const PLAYGROUND_ASSIGNEES: NonNullable<CommentConfig["assignees"]> = [
  { id: "you", name: PLAYGROUND_COMMENT_AUTHOR.name, kind: "user" },
  { id: "claude", name: "Claude", kind: "agent" },
  { id: "codex", name: "Codex", kind: "agent" },
];

export const PLAYGROUND_COMMENT_CONFIG: CommentConfig = {
  statuses: DEFAULT_COMMENT_STATUSES,
  assignees: PLAYGROUND_ASSIGNEES,
  canEditThread: (root) => root.status !== "closed" && !root.submission,
};

/** A comment as the API returns it: tagged with the page it was left on. */
export type PlaygroundComment = Comment & {
  element?: CommentElementContext;
  promptRun?: StoredPromptRun;
  lint?: StoredComment["lint"];
  styleEdit?: StoredStyleEdit;
};
export type PageComment = PlaygroundComment & { page: string };

/** What the playground posts for a new root: the library's input plus the refused style edit being requested. */
export type PlaygroundCommentCreateInput = CommentCreateInput & {
  styleEdit?: StoredStyleEdit;
};

/**
 * The root an anchor's locators are computed against. Dialog anchors get none:
 * their element lives in a portal outside the artifact and is usually closed
 * when the page is reloaded, so only the anchor itself can find it.
 */
function locatorRoot(
  anchor: string,
  content: Element | null,
): { root?: Element } {
  return content && overlayLabel(anchor) === null ? { root: content } : {};
}

const COMMENT_POLL_MS = 5000;
const NO_COMMENTS: PageComment[] = [];

export type AgentRunOptions = {
  /** Start a new playground-managed session instead of reusing the page's; refused together with a `target`. */
  fresh?: boolean;
  /** The live session this browser chose for the comment's page; the server checks it is still there. Absent sends to the playground's agent. */
  target?: SessionAgentTarget;
};

export type PlaygroundComments = {
  comments: PlaygroundComment[];
  allComments: PageComment[];
  loading: boolean;
  /** Surfaced as a banner — a broken backend must never look like "no comments". */
  error: string | null;
  create: (input: PlaygroundCommentCreateInput, actionId?: string) => Promise<void>;
  /** Captures an element's source, HTML and locators as the comments store them. */
  captureSelection: (
    anchor: string,
    target: Element,
  ) => Promise<CommentElementCaptureContext>;
  prepareSelection: (
    anchor: string,
    target: Element,
    screenshot?: Promise<CommentScreenshotCapture>,
  ) => void;
  reply: (input: CommentReplyInput) => Promise<void>;
  edit: (id: string, body: string) => Promise<void>;
  updateStatus: (id: string, status: string) => Promise<void>;
  /** Claim a thread for the current user. */
  acknowledge: (id: string) => Promise<void>;
  /** Hand a thread to `assignee`, or clear the hand-off with `null`. */
  assign: (id: string, assignee: CommentAuthor | null) => Promise<void>;
  close: (id: string) => Promise<void>;
  /**
   * Send a thread to the shared agent session. `runtime` is required only when
   * no session is live, in which case it starts one.
   */
  runAgent: (id: string, runtime?: AgentSessionRuntime, options?: AgentRunOptions) => Promise<void>;
  /** Send every open thread of `page` to one session in a single delivery; the options are `runAgent`'s. */
  runAgentBatch: (page: string, runtime?: AgentSessionRuntime, options?: AgentRunOptions) => Promise<void>;
  commentAndReopen: (id: string, body: string) => Promise<void>;
  updateRating: (id: string, rating: CommentRating) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

export function useComments(
  page: string,
  contentRef: RefObject<HTMLDivElement | null>,
  options: {
    enabled?: boolean;
    poll?: boolean;
    all?: boolean;
    capture?: (
      input: CommentCreateInput,
      actionId: string,
    ) => Promise<CommentElementCaptureContext>;
  } = {},
): PlaygroundComments {
  const reload = usePageReload();
  const captureRef = useRef(options.capture);
  const enabled = options.enabled !== false;
  const all = Boolean(options.all);
  useLayoutEffect(() => {
    captureRef.current = options.capture;
  });
  const [outbox, setOutbox] = useState<PageComment[]>([]);
  const [hiddenRoots, setHiddenRoots] = useState<Set<string>>(new Set());
  const sending = outbox.some((comment) => comment.submission?.state === "sending");
  // While a comment is being sent a poll could list it beside its own pending entry.
  const poll = Boolean(options.poll) && !sending;
  const polling = { refetchInterval: poll ? COMMENT_POLL_MS : false, refetchOnWindowFocus: poll } as const;
  const pageEnabled = enabled && page !== "";
  const allEnabled = enabled && all;
  const pageQuery = useQuery({ ...commentListQuery(page), ...polling, enabled: pageEnabled }, queryClient);
  const allQuery = useQuery({ ...commentListQuery(null), ...polling, enabled: allEnabled }, queryClient);
  const pageError = useQueryError(pageQuery, page);
  const allError = useQueryError(allQuery, "all");
  const failure = (pageEnabled ? pageError : null) ?? (allEnabled ? allError : null);
  const error = failure ? errorMessage(failure) : null;
  const loading = error === null && ((pageEnabled && pageQuery.isPending) || (allEnabled && allQuery.isPending));
  const pageData = (pageEnabled ? pageQuery.data?.comments : undefined) ?? NO_COMMENTS;
  const allData = (allEnabled ? allQuery.data?.comments : undefined) ?? NO_COMMENTS;
  const preparedSelection = useRef<{
    page: string;
    anchor: string;
    target: Element;
    context: Promise<PromiseSettledResult<CommentElementContext>>;
    screenshot?: Promise<CommentScreenshotCapture>;
  } | null>(null);

  const captureSelection = useCallback(
    (anchor: string, target: Element) =>
      captureElementContext(target, {
        fallbackSource: pageSourcePath(page),
        ...locatorRoot(anchor, contentRef.current),
      }),
    [contentRef, page],
  );

  const prepareSelection = useCallback(
    (
      anchor: string,
      target: Element,
      screenshot?: Promise<CommentScreenshotCapture>,
    ) => {
      preparedSelection.current = {
        page,
        anchor,
        target,
        context: captureSelection(anchor, target).then(
          (value) => ({ status: "fulfilled" as const, value }),
          (reason: unknown) => ({ status: "rejected" as const, reason }),
        ),
        ...(screenshot ? { screenshot } : {}),
      };
    },
    [captureSelection, page],
  );

  useEffect(() => {
    preparedSelection.current = null;
  }, [page]);
  // Other writers (review decisions, error reports) announce their change with this event.
  useEffect(() => {
    if (!enabled) return;
    const update = () => { void queryClient.invalidateQueries({ queryKey: COMMENTS_KEY }); };
    window.addEventListener(FEEDBACK_UPDATED_EVENT, update);
    return () => window.removeEventListener(FEEDBACK_UPDATED_EVENT, update);
  }, [enabled]);
  useEffect(() => {
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending]);
  useEffect(() => {
    const update = (event: Event) => {
      const { ids, hidden } = (event as CustomEvent<{ ids: string[]; hidden: boolean }>).detail;
      setHiddenRoots(previous => { const next = new Set(previous); for (const id of ids) { if (hidden) next.add(id); else next.delete(id); } return next; });
    };
    window.addEventListener("playground-feedback-visibility", update);
    return () => window.removeEventListener("playground-feedback-visibility", update);
  }, []);

  /** Tells every reader of feedback that it changed, and waits for the lists to be read again. */
  const changed = useCallback(async () => {
    window.dispatchEvent(new Event(FEEDBACK_UPDATED_EVENT));
    // Joins the read the listener above just started rather than starting a second one.
    await queryClient.invalidateQueries({ queryKey: COMMENTS_KEY }, { cancelRefetch: false });
  }, []);

  const mutate = useCallback(
    async (
      run: () => Promise<unknown>,
    ) => {
      // A poll sent before this change must not land after it.
      await queryClient.cancelQueries({ queryKey: COMMENTS_KEY });
      try {
        await run();
      } finally {
        await changed();
      }
    },
    [changed],
  );

  const post = useCallback(
    (url: string, payload: Record<string, unknown>) =>
      requestJson<PlaygroundComment>(url, jsonBody("POST", payload)),
    [],
  );

  const persistCreate = useCallback(
    (input: PlaygroundCommentCreateInput, actionId = "plain") =>
        (async () => {
          if (actionId !== "plain" && actionId !== "screenshot") {
            throw new Error(
              `Unknown comment create action ${JSON.stringify(actionId)}`,
            );
          }
          let expectedSource: string | undefined;
          if (input.reviewDecision) {
            const payload = await requestJson<{ source: string }>(`${SOURCES_ROUTE}?slug=${encodeURIComponent(page)}`);
            if (typeof payload.source !== "string") throw new Error("Could not read review source");
            expectedSource = payload.source;
          }
          if (captureRef.current) {
            const element = await captureRef.current(input, actionId);
            if (actionId === "screenshot" && element.screenshot?.status !== "captured") throw new Error("Screenshot could not be captured; the comment was not sent");
            const saved = await post(COMMENTS_ROUTE, {
              page,
              body: input.body,
              author: PLAYGROUND_COMMENT_AUTHOR,
              anchor: input.anchor ?? null,
              ...(input.rating ? { rating: input.rating } : {}),
              ...(input.styleEdit ? { styleEdit: input.styleEdit } : {}),
              ...(input.reviewDecision ? { reviewDecision: input.reviewDecision, expectedSource } : {}),
              ...(input.assignee ? { assignee: input.assignee } : {}),
              element,
            });
            if (input.reviewDecision) await reload({ reason: "review", page });
            return saved;
          }
          const anchor = input.anchor ?? null;
          const content = contentRef.current;
          if (!content) {
            throw new Error(
              "Playground content is not mounted for comment capture",
            );
          }
          const prepared =
            preparedSelection.current?.page === page &&
            preparedSelection.current.anchor === anchor
              ? preparedSelection.current
              : null;
          // A dialog may close between picking an element and posting; the
          // prepared selection captured its context while it was still open.
          const target =
            anchor === null || anchor === DOCUMENT_ANCHOR
              ? content
              : (anchorTarget(content, anchor) ?? prepared?.target);
          if (!target) {
            throw new Error(
              `Comment anchor ${JSON.stringify(anchor)} no longer matches an element`,
            );
          }
          const screenshot =
            actionId === "screenshot"
              ? (prepared?.screenshot ?? captureScreenshot(target))
              : null;
          const context = prepared
            ? prepared.context.then((result) => {
                if (result.status === "rejected") throw result.reason;
                return result.value;
              })
            : anchor === null || anchor === DOCUMENT_ANCHOR
              ? Promise.resolve({
                  source: pageSourcePath(page),
                  html: captureElementHtml(target),
                })
              : captureElementContext(target, {
                  fallbackSource: pageSourcePath(page),
                  ...locatorRoot(anchor, content),
                });
          const capturedContext = await context;
          const capturedScreenshot = await screenshot;
          if (actionId === "screenshot" && capturedScreenshot?.status !== "captured") throw new Error("Screenshot could not be captured; the comment was not sent");
          const element: CommentElementCaptureContext = {
            ...capturedContext,
            ...(page.startsWith("document:") ? { source: pageSourcePath(page) } : {}),
            ...(capturedScreenshot ? { screenshot: capturedScreenshot } : {}),
          };

          const saved = await post(COMMENTS_ROUTE, {
            page,
            body: input.body,
            author: PLAYGROUND_COMMENT_AUTHOR,
            anchor,
            ...(input.rating ? { rating: input.rating } : {}),
            ...(input.styleEdit ? { styleEdit: input.styleEdit } : {}),
            ...(input.reviewDecision
              ? { reviewDecision: input.reviewDecision }
              : {}),
            ...(input.assignee ? { assignee: input.assignee } : {}),
            element,
            ...(expectedSource === undefined ? {} : { expectedSource }),
          });
          if (input.reviewDecision) await reload({ reason: "review", page });
          if (preparedSelection.current === prepared) {
            preparedSelection.current = null;
          }
          return saved;
        })(),
    [contentRef, page, post, reload],
  );

  const create = useCallback(async (input: PlaygroundCommentCreateInput, actionId = "plain") => {
    // Not awaited: the capture below must start inside the click that posts.
    void queryClient.cancelQueries({ queryKey: COMMENTS_KEY });
    if (input.reviewDecision || input.styleEdit) { await persistCreate(input, actionId); await changed(); return; }
    const id = `pending-${crypto.randomUUID()}`;
    const entry: PageComment = { ...input, id, page, createdAt: new Date().toISOString(), author: PLAYGROUND_COMMENT_AUTHOR, submission: { state: "sending" } };
    setOutbox(previous => [...previous, entry]);
    try {
      const saved = await persistCreate(input, actionId);
      await changed();
      upsertComment(page, { ...saved, page });
      upsertComment(null, { ...saved, page });
      setOutbox(previous => previous.filter(comment => comment.id !== id));
    } catch (cause) {
      setOutbox(previous => previous.map(comment => comment.id === id ? { ...comment, submission: { state: "failed", error: errorMessage(cause) } } : comment));
      // The person may have moved on from the page whose rail shows the failed entry.
      reportEditError(cause);
      throw cause;
    }
  }, [page, persistCreate, changed]);

  const reply = useCallback(
    (input: CommentReplyInput) =>
      mutate(() =>
        post(
          `${COMMENTS_ROUTE}/${encodeURIComponent(input.parentId)}/replies`,
          {
            body: input.body,
            author: PLAYGROUND_COMMENT_AUTHOR,
          },
        ),
      ),
    [mutate, post],
  );

  const updateStatus = useCallback(
    (id: string, status: string) =>
      mutate(
        () => {
          if (status === "resolved") {
            return post(
              `${COMMENTS_ROUTE}/${encodeURIComponent(id)}/resolve`,
              {},
            );
          }
          if (status === "open") {
            return post(`${COMMENTS_ROUTE}/${encodeURIComponent(id)}/reopen`, {
              author: PLAYGROUND_COMMENT_AUTHOR,
            });
          }
          throw new Error(
            `Status ${JSON.stringify(status)} cannot be set directly; use acknowledge, assign, resolve or reopen`,
          );
        },
      ),
    [mutate, post],
  );

  const acknowledge = useCallback(
    (id: string) =>
      mutate(
        () =>
          post(`${COMMENTS_ROUTE}/${encodeURIComponent(id)}/acknowledge`, {
            author: PLAYGROUND_COMMENT_AUTHOR,
          }),
      ),
    [mutate, post],
  );

  const assign = useCallback(
    (id: string, assignee: CommentAuthor | null) =>
      mutate(
        () =>
          post(`${COMMENTS_ROUTE}/${encodeURIComponent(id)}/assign`, {
            author: PLAYGROUND_COMMENT_AUTHOR,
            assignee:
              assignee === null
                ? null
                : {
                    name: assignee.name,
                    ...(assignee.kind ? { kind: assignee.kind } : {}),
                  },
          }),
      ),
    [mutate, post],
  );

  const close = useCallback(
    (id: string) =>
      mutate(
        () =>
          post(`${COMMENTS_ROUTE}/${encodeURIComponent(id)}/close`, {
            author: PLAYGROUND_COMMENT_AUTHOR,
          }),
      ),
    [mutate, post],
  );

  const runAgent = useCallback(
    (id: string, runtime?: AgentSessionRuntime, options?: AgentRunOptions) =>
      mutate(
        () =>
          post(`${COMMENTS_ROUTE}/${encodeURIComponent(id)}/agent-run`, {
            author: PLAYGROUND_COMMENT_AUTHOR,
            ...(runtime ? { runtime } : {}),
            ...(options?.fresh ? { fresh: true } : {}),
            ...(options?.target ? { target: options.target } : {}),
          }),
      ),
    [mutate, post],
  );

  const runAgentBatch = useCallback(
    (targetPage: string, runtime?: AgentSessionRuntime, options?: AgentRunOptions) =>
      mutate(
        () =>
          post(`${COMMENTS_ROUTE}/agent-run/batch`, {
            author: PLAYGROUND_COMMENT_AUTHOR,
            page: targetPage,
            ...(runtime ? { runtime } : {}),
            ...(options?.fresh ? { fresh: true } : {}),
            ...(options?.target ? { target: options.target } : {}),
          }),
      ),
    [mutate, post],
  );

  const commentAndReopen = useCallback(
    (id: string, body: string) =>
      mutate(
        () =>
          post(`${COMMENTS_ROUTE}/${encodeURIComponent(id)}/reopen`, {
            author: PLAYGROUND_COMMENT_AUTHOR,
            body,
          }),
      ),
    [mutate, post],
  );

  const patch = useCallback(
    (id: string, changes: { body: string } | { rating: CommentRating }) =>
      mutate(() =>
        requestJson(`${COMMENTS_ROUTE}/${encodeURIComponent(id)}`, jsonBody("PATCH", changes)),
      ),
    [mutate],
  );
  const edit = useCallback((id: string, body: string) => patch(id, { body }), [patch]);
  const updateRating = useCallback((id: string, rating: CommentRating) => patch(id, { rating }), [patch]);

  const remove = useCallback(
    (id: string) =>
      mutate(
        () => requestJson(`${COMMENTS_ROUTE}/${encodeURIComponent(id)}`, {
          method: "DELETE",
        }),
      ),
    [mutate],
  );

  const comments = useMemo(
    () => shown([...pageData, ...outbox.filter(comment => comment.page === page)], hiddenRoots),
    [pageData, outbox, hiddenRoots, page],
  );
  const allComments = useMemo(
    () => shown([...(all ? allData : pageData), ...outbox.filter(comment => all || comment.page === page)], hiddenRoots),
    [all, allData, pageData, outbox, hiddenRoots, page],
  );

  return useMemo(() => ({
    comments,
    allComments,
    loading,
    error,
    create,
    captureSelection,
    prepareSelection,
    reply,
    edit,
    updateStatus,
    acknowledge,
    assign,
    close,
    runAgent,
    runAgentBatch,
    commentAndReopen,
    updateRating,
    remove,
  }), [comments, allComments, loading, error, create, captureSelection, prepareSelection, reply, edit, updateStatus, acknowledge, assign, close, runAgent, runAgentBatch, commentAndReopen, updateRating, remove]);
}

/** Without the threads a pending deletion is hiding. */
function shown(comments: PageComment[], hiddenRoots: ReadonlySet<string>): PageComment[] {
  return hiddenRoots.size === 0 ? comments : comments.filter(comment => !hiddenRoots.has(comment.id) && !hiddenRoots.has(comment.parentId ?? ""));
}
