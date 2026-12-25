import {
  useCallback,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Button,
  ActionError,
  DropdownMenu,
  InputField,
  Modal,
  useCommentContext,
  type Comment,
  type CommentReviewDecision,
  type DropdownMenuItem,
} from "@flanksource/clicky-ui";
import {
  UiCheck,
  UiCopy,
  UiDownload,
  UiEdit,
  UiTrash,
  UiClose,
} from "@flanksource/clicky-ui/icons";

import {
  elementBoxWithin,
  resolveAnchor,
  type Box,
} from "../comments/dom-anchor";
import { writeClipboard } from "../../../../packages/ui/src/comments/gavel/clipboard";
import { LIVE_SERVER } from "../live-server";
import { usePageReload } from "../page-reload";
import { EditingScope, setRemoved } from "@flanksource/page-runtime/editing";
import { beginEditWrite } from "../visual-edit/edit-state";
import { useBrowserSession } from "../browser-mode/session";
import { requestJson } from "../api";
import {
  copyElement,
  downloadElement,
  publishElement,
  reviewContent,
  type ExportFormat,
} from "./export";
import { SOURCES_ROUTE } from "../routes";

const EXPORT_FORMATS: ExportFormat[] = ["svg", "png", "html"];

// Browser mode only, and it carries the page runtime host.
const FrameReviewProvider = lazy(async () => ({ default: (await import("../browser-mode/FrameReviewProvider")).FrameReviewProvider }));
const REVIEW_ID = /^[A-Za-z][A-Za-z0-9:_-]*$/;

type Reviewable = { id: string; element: HTMLElement; box: Box };
type PendingAction = {
  id: string;
  kind: "rejected" | "revision_requested" | "delete";
};

function anchorFor(id: string): string {
  return `[data-review-id="${id}"]`;
}

function latestDecision(
  comments: readonly Comment[],
  id: string,
): CommentReviewDecision | undefined {
  return comments
    .filter(
      (comment) =>
        !comment.parentId &&
        comment.anchor === anchorFor(id) &&
        comment.reviewDecision,
    )
    .at(-1)?.reviewDecision;
}

async function sourceRequest(slug: string): Promise<string> {
  const payload = await requestJson<{ source: string }>(
    `${SOURCES_ROUTE}?slug=${encodeURIComponent(slug)}`,
  );
  if (typeof payload.source !== "string") throw new Error("Could not read page source");
  return payload.source;
}

async function mutateSource(
  method: "POST" | "DELETE",
  body: Record<string, unknown>,
): Promise<void> {
  await requestJson(`${SOURCES_ROUTE}/reviewables`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function ReviewProvider(props: Parameters<typeof LocalReviewProvider>[0]) {
  const browser = useBrowserSession();
  if (!browser) return <LocalReviewProvider {...props} />;
  // The page mounts only once the module is here: mounting it first would load its frame twice.
  return <Suspense fallback={<p role="status">Loading review…</p>}><FrameReviewProvider {...props} session={browser} /></Suspense>;
}

function LocalReviewProvider({
  page,
  active,
  sourceDirty,
  contentRef,
  scrollRef,
  children,
}: {
  page: string;
  active: boolean;
  sourceDirty: boolean;
  contentRef: RefObject<HTMLElement | null>;
  scrollRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const reload = usePageReload();
  const context = useCommentContext();
  const [items, setItems] = useState<Reviewable[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [dialogError, setDialogError] = useState<unknown>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setDialogError(null); }, [pending?.id, pending?.kind, page]);
  const frameRef = useRef<number | null>(null);
  const current = useRef({ page, active, sourceDirty, contentRef, scrollRef });
  current.current = { page, active, sourceDirty, contentRef, scrollRef };

  const recompute = useCallback(() => {
    const content = contentRef.current;
    const scroll = scrollRef.current;
    if (!content || !scroll || !active) {
      setItems([]);
      return;
    }
    const seen = new Set<string>();
    const next: Reviewable[] = [];
    for (const element of content.querySelectorAll<HTMLElement>(
      "[data-review-id]",
    )) {
      if (element.getClientRects().length === 0) continue;
      const id = element.dataset.reviewId ?? "";
      if (!REVIEW_ID.test(id) || seen.has(id)) {
        setError(
          `Review id ${JSON.stringify(id)} must be valid and unique on this page`,
        );
        return;
      }
      seen.add(id);
      next.push({ id, element, box: elementBoxWithin(element, scroll) });
    }
    setItems((previous) =>
      previous.length === next.length &&
      previous.every((item, index) => {
        const candidate = next[index];
        return (
          candidate &&
          item.id === candidate.id &&
          item.element === candidate.element &&
          item.box.left === candidate.box.left &&
          item.box.top === candidate.box.top &&
          item.box.width === candidate.box.width &&
          item.box.height === candidate.box.height
        );
      })
        ? previous
        : next,
    );
  }, [active, contentRef, scrollRef]);

  useEffect(() => {
    const content = contentRef.current;
    const scroll = scrollRef.current;
    if (!content || !scroll) return;
    const schedule = () => {
      if (frameRef.current !== null) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        recompute();
      });
    };
    schedule();
    const mutation = new MutationObserver(schedule);
    mutation.observe(content, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-review-id", "class", "data-show-rejected"],
    });
    const resize = new ResizeObserver(schedule);
    resize.observe(content);
    scroll.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      mutation.disconnect();
      resize.disconnect();
      scroll.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [contentRef, recompute, scrollRef]);

  const reviewableFrom = (element: Element): HTMLElement | null => {
    const found = element.closest("[data-review-id]");
    return found instanceof HTMLElement &&
      current.current.contentRef.current?.contains(found)
      ? found
      : null;
  };

  const approve = async (id: string) => {
    setError(null);
    try {
      if (sourceDirty) throw new Error("Save or revert the source before reviewing an element");
      await context.callbacks.onCreate?.({
        anchor: anchorFor(id),
        body: "",
        reviewDecision: "approved",
      });
    } catch (cause) {
      setError(cause);
    }
  };

  const mark = async (element: Element) => {
    const options = current.current;
    if (!options.active || options.sourceDirty)
      throw new Error("Save or revert the source before marking an element");
    const api = window.__REACT_GRAB__;
    if (!api) throw new Error("React Grab is not ready");
    const source = await api.getSource(element);
    const expectedSource = await sourceRequest(options.page);
    await mutateSource("POST", {
      slug: options.page,
      expectedSource,
      ...(element.id ? { domId: element.id } : {}),
      ...(source?.filePath ? { sourcePath: source.filePath } : {}),
      ...(source?.lineNumber ? { line: source.lineNumber } : {}),
      ...(source?.columnNumber ? { column: source.columnNumber } : {}),
    });
    await reload({ reason: "review", page: options.page });
  };

  const submit = async () => {
    if (!pending || busy) return;
    const { id, kind } = pending;
    if (kind !== "delete" && !draft.trim()) return;
    setBusy(true);
    setDialogError(null);
    const finish = kind === "delete" ? beginEditWrite() : null;
    try {
      if (sourceDirty) throw new Error("Save or revert the source before reviewing an element");
      if (kind === "delete") {
        if (sourceDirty)
          throw new Error(
            "Save or revert the source before deleting an element",
          );
        const element = items.find((item) => item.id === id)?.element;
        if (!element)
          throw new Error(
            `Review element ${JSON.stringify(id)} is no longer on the page`,
          );
        const associatedCommentIds = context.comments
          .filter((comment) => {
            if (comment.parentId || !comment.anchor) return false;
            const target = resolveAnchor(
              contentRef.current ?? element,
              comment.anchor,
            );
            return target !== null && element.contains(target);
          })
          .map((comment) => comment.id);
        setRemoved(`review:${page}:${id}`, true);
        window.dispatchEvent(new CustomEvent("playground-feedback-visibility", { detail: { ids: associatedCommentIds, hidden: true } }));
        try { await mutateSource("DELETE", {
          slug: page,
          reviewId: id,
          associatedCommentIds,
          expectedSource: await sourceRequest(page),
        });
        } catch (cause) { setRemoved(`review:${page}:${id}`, false); window.dispatchEvent(new CustomEvent("playground-feedback-visibility", { detail: { ids: associatedCommentIds, hidden: false } })); throw cause; }
        setPending(null);
        window.dispatchEvent(new Event("playground-feedback-updated"));
        finish?.();
      } else {
        await context.callbacks.onCreate?.({
          anchor: anchorFor(id),
          body: draft.trim(),
          reviewDecision: kind,
        });
        setPending(null);
        setDraft("");
      }
    } catch (cause) {
      finish?.(cause);
      setDialogError(cause);
    } finally {
      setBusy(false);
    }
  };

  const exportItems = (id: string, element: HTMLElement): DropdownMenuItem[] => {
    const title = `${page.replace(/[^A-Za-z0-9_-]+/g, "-")}-${id.replace(/:/g, "-")}`;
    const run = (action: Promise<void>) => {
      setError(null);
      action.catch((cause: unknown) =>
        setError(cause),
      );
    };
    return [
      ...EXPORT_FORMATS.map((format) => ({
        group: "Copy",
        label: format.toUpperCase(),
        icon: UiCopy,
        onSelect: () => run(copyElement(element, format, title)),
      })),
      ...EXPORT_FORMATS.map((format) => ({
        group: "Copy link",
        label: format.toUpperCase(),
        icon: UiCopy,
        onSelect: () =>
          run(writeClipboard(publishElement(element, format, title))),
      })),
      ...EXPORT_FORMATS.map((format) => ({
        group: "Download",
        label: format.toUpperCase(),
        icon: UiDownload,
        onSelect: () => run(downloadElement(element, format, title)),
      })),
    ];
  };

  const latest = useRef({
    mark,
    approve,
    setPending,
    setError,
    reviewableFrom,
  });
  latest.current = { mark, approve, setPending, setError, reviewableFrom };

  useEffect(() => {
    let registered = false;
    const register = () => {
      const api = window.__REACT_GRAB__;
      if (!api || registered) return;
      api.registerPlugin({
        name: "playground-review",
        actions: [
          {
            id: "make-reviewable",
            label: "Make reviewable",
            enabled: ({ element }) =>
              current.current.active &&
              !current.current.sourceDirty &&
              Boolean(current.current.contentRef.current?.contains(element)) &&
              !latest.current.reviewableFrom(element),
            onAction: async (action) => {
              action.hideContextMenu();
              action.cleanup();
              try {
                await latest.current.mark(action.element);
              } catch (cause) {
                latest.current.setError(
                  cause,
                );
              }
            },
          },
          ...(
            ["approved", "rejected", "revision_requested", "delete"] as const
          ).map((kind) => ({
            id: `review-${kind}`,
            label:
              kind === "approved"
                ? "Approve"
                : kind === "rejected"
                  ? "Reject with comment"
                  : kind === "revision_requested"
                    ? "Request revision"
                    : "Delete source and feedback",
            enabled: ({ element }: { element: Element }) =>
              Boolean(
                current.current.active &&
                !current.current.sourceDirty &&
                latest.current.reviewableFrom(element) &&
                (kind !== "delete" || !current.current.sourceDirty),
              ),
            onAction: (action: {
              element: Element;
              hideContextMenu: () => void;
              cleanup: () => void;
            }) => {
              const target = latest.current.reviewableFrom(action.element);
              if (!target?.dataset.reviewId)
                throw new Error("selected element is not reviewable");
              action.hideContextMenu();
              action.cleanup();
              if (kind === "approved")
                void latest.current.approve(target.dataset.reviewId);
              else
                latest.current.setPending({
                  id: target.dataset.reviewId,
                  kind,
                });
            },
          })),
        ],
      });
      registered = true;
    };
    window.addEventListener("react-grab:init", register);
    register();
    return () => {
      window.removeEventListener("react-grab:init", register);
      if (registered)
        window.__REACT_GRAB__?.unregisterPlugin("playground-review");
    };
  }, []);

  return (
    <EditingScope scope={page}>
      {children}
      {active && (
        <div
          className="pointer-events-none absolute inset-0 z-20"
          aria-label="Review controls"
        >
          {items.map(({ id, element, box }) => {
            const decision = latestDecision(context.comments, id);
            return (
              <div
                key={id}
                data-review-controls-for={id}
                className="pointer-events-auto absolute flex items-center gap-1 rounded-md border border-border bg-background px-1 py-0.5 text-[10px] shadow-sm"
                style={{
                  left: box.left + box.width - 4,
                  top: box.top,
                  transform: "translateX(-100%)",
                }}
              >
                <span className="font-medium text-muted-foreground">
                  {decision === "approved"
                    ? "Approved"
                    : decision === "rejected"
                      ? "Rejected"
                      : decision === "revision_requested"
                        ? "Revision requested"
                        : "Review"}
                </span>
                <button
                  type="button"
                  aria-label={`Approve ${id}`}
                  title="Approve"
                  disabled={sourceDirty || busy}
                  onClick={() => void approve(id)}
                >
                  <UiCheck className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Reject ${id}`}
                  title="Reject with comment"
                  disabled={sourceDirty || busy}
                  onClick={() => setPending({ id, kind: "rejected" })}
                >
                  <UiClose className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Request revision ${id}`}
                  title="Request revision"
                  disabled={sourceDirty || busy}
                  onClick={() => setPending({ id, kind: "revision_requested" })}
                >
                  <UiEdit className="size-3.5" />
                </button>
                <DropdownMenu
                  align="right"
                  menuLabel={`Export ${id}`}
                  items={exportItems(id, reviewContent(element))}
                  trigger={
                    <button
                      type="button"
                      aria-label={`Export ${id}`}
                      title="Copy or download as SVG, PNG or HTML"
                    >
                      <UiDownload className="size-3.5" />
                    </button>
                  }
                />
                <button
                  type="button"
                  aria-label={`Delete ${id}`}
                  title={
                    sourceDirty
                      ? "Save or revert source first"
                      : "Delete source and feedback"
                  }
                  disabled={sourceDirty || !LIVE_SERVER}
                  onClick={() => setPending({ id, kind: "delete" })}
                >
                  <UiTrash className="size-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {error !== null && <ActionError error={error} context={[["Artifact", page]]} className="absolute bottom-2 left-2 max-w-lg bg-background" />}
      <Modal
        open={pending !== null}
        onClose={() => {
          if (!busy) setPending(null);
        }}
        title={
          pending?.kind === "delete"
            ? "Delete reviewable element"
            : pending?.kind === "rejected"
              ? "Reject with comment"
              : "Request revision"
        }
        size="sm"
        expandable={false}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setPending(null)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant={pending?.kind === "delete" ? "destructive" : "default"}
              loading={busy}
              disabled={pending?.kind !== "delete" && !draft.trim()}
              onClick={() => void submit()}
            >
              {pending?.kind === "delete"
                ? "Delete source and feedback"
                : "Save decision"}
            </Button>
          </div>
        }
      >
        {dialogError !== null && pending && <ActionError error={dialogError} title="Review failed" context={[["Artifact", page], ["Review", pending.id], ["Operation", pending.kind]]} className="mb-3" />}
        {pending?.kind === "delete" ? (
          <p className="text-sm">
            Remove {pending.id} from {page} source and delete its associated
            feedback?
          </p>
        ) : (
          <label className="block text-sm font-medium">
            Comment
            <InputField
              as="textarea"
              rows={4}
              value={draft}
              onChange={setDraft}
              className="mt-2"
            />
          </label>
        )}
      </Modal>
    </EditingScope>
  );
}
