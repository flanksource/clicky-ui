import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CommentPersistenceBoundary } from "./CommentPersistenceBoundary";
import { CommentProposalContext, useProposalCallbacks } from "./proposal-context";
import { useCommentState } from "./comment-persistence";
import { deriveAnchorCounts, deriveAnchorMeta } from "./comment-utils";
import {
  CommentContext,
  CommentAnchorActionsContext,
  CommentAnchorStoreContext,
  createCommentAnchorStore,
  exactAnchorResolver,
  type AnchorResolver,
  type CommentAnchorActions,
  type CommentContextValue,
  type CommentRailMode,
  type CommentScrollOptions,
} from "./comment-context";
import {
  type Comment,
  type CommentAnchor,
  type CommentCallbacks,
  type CommentConfig,
  type CommentProposalCallbacks,
} from "./comment-types";

const NO_PROPOSAL_CALLBACKS: CommentProposalCallbacks = {};

export type CommentProviderProps =CommentCallbacks & {
  children: ReactNode;
  /** All comments for the document; counts and metadata are derived from these. */
  comments: Comment[];
  config: CommentConfig;
  /** Strategy to map a requested anchor onto a registered one. Defaults to exact. */
  resolveAnchor?: AnchorResolver;
  /** Reports rail actions so a host can synchronize external visibility state. */
  onRailModeChange?: (mode: CommentRailMode) => void;
  /** Delegate navigation when the annotated document lives outside this frame. */
  onScrollToAnchor?: (
    anchor: CommentAnchor,
    options: CommentScrollOptions
  ) => boolean;
  /** Report anchor geometry supplied by an external document. Null means unavailable. */
  getAnchorTop?: (anchor: CommentAnchor) => number | null;
  /**
   * Rail mode on mount. Use "all" where the host already decided the rail is
   * visible, so the reader is not asked to open it a second time.
   */
  initialRailMode?: CommentRailMode;
  /** Document controls shown in the comment rail's header, including compact dialogs. */
  railHeaderActions?: ReactNode;
  /** Recover comment UI and drafts in this tab under a document-specific key. */
  persistenceKey?: string;
  /** The comments are still being fetched; the side panel shows a loading status, not an empty rail. */
  loading?: boolean;
  /** Why fetching the comments failed; the side panel announces it instead of showing an empty rail. */
  error?: Error | string | null;
  /** Re-runs the failed fetch; the side panel offers Retry beside the error when this is set. */
  onRetry?: () => void;
};

/**
 * Supplies comment state to a document subtree: derived per-anchor counts and
 * metadata, rail open/focus state, and a generic anchor registry (cells call
 * `registerAnchor` so the side panel can scroll-align to them). Owns no
 * fetching — `comments` and the callbacks are controlled by the consumer.
 */
export function CommentProvider(props: CommentProviderProps) {
  return <CommentPersistenceBoundary {...(props.persistenceKey ? { scope: props.persistenceKey } : {})}><CommentProviderInner {...props} /></CommentPersistenceBoundary>;
}

function CommentProviderInner({
  children,
  comments,
  config,
  resolveAnchor = exactAnchorResolver,
  onRailModeChange,
  onScrollToAnchor,
  getAnchorTop: externalAnchorTop,
  onCreate,
  onReply,
  onUpdateStatus,
  onClose,
  onAcknowledge,
  onAssign,
  onUpdateRating,
  onDelete,
  onEdit,
  onEditReply,
  onDeleteReply,
  onCreateTodo,
  onChecklistToggle,
  onMention,
  onApplyProposal,
  onRejectProposal,
  onRequestRevision,
  loadProposalDiff,
  initialRailMode = "closed",
  railHeaderActions,
  persistenceKey,
  loading,
  error,
  onRetry,
}: CommentProviderProps) {
  const [railMode, setRailMode] = useCommentState<CommentRailMode>("rail", initialRailMode);
  const [focusedAnchor, setFocusedAnchor] = useCommentState<CommentAnchor | null>("focused-anchor", null);
  const [highlightAnchor, setHighlightAnchor] = useState<CommentAnchor | null>(null);
  // A new persistence scope keeps the subtree mounted: scoped state comes from the new store, the transient highlight resets.
  const [highlightScope, setHighlightScope] = useState(persistenceKey);
  if (highlightScope !== persistenceKey) {
    setHighlightScope(persistenceKey);
    setHighlightAnchor(null);
  }
  // The stable actions below must write to the current scope's store, not the one they were created with.
  const scopedSetters = useRef({ setRailMode, setFocusedAnchor });
  const railModeRef = useRef<CommentRailMode>(railMode);
  const onRailModeChangeRef = useRef(onRailModeChange);
  const onScrollToAnchorRef = useRef(onScrollToAnchor);
  const externalAnchorTopRef = useRef(externalAnchorTop);
  const resolveAnchorRef = useRef(resolveAnchor);
  const anchorEls = useRef<Record<string, Element>>({});
  const contentRef = useRef<HTMLDivElement | null>(null);

  const commentCounts = useMemo(() => deriveAnchorCounts(comments), [comments]);
  const commentMeta = useMemo(() => deriveAnchorMeta(comments), [comments]);
  const [anchorStore] = useState(createCommentAnchorStore);

  useLayoutEffect(() => {
    scopedSetters.current = { setRailMode, setFocusedAnchor };
    railModeRef.current = railMode;
    onRailModeChangeRef.current = onRailModeChange;
    onScrollToAnchorRef.current = onScrollToAnchor;
    externalAnchorTopRef.current = externalAnchorTop;
    resolveAnchorRef.current = resolveAnchor;
  }, [setRailMode, setFocusedAnchor, railMode, onRailModeChange, onScrollToAnchor, externalAnchorTop, resolveAnchor]);

  const focusAnchor = useCallback((anchor: CommentAnchor) => {
    scopedSetters.current.setFocusedAnchor(anchor);
    railModeRef.current = "focused";
    scopedSetters.current.setRailMode("focused");
    onRailModeChangeRef.current?.("focused");
  }, []);

  const openCommentList = useCallback(() => {
    const next = railModeRef.current === "all" ? "closed" : "all";
    railModeRef.current = next;
    scopedSetters.current.setRailMode(next);
    onRailModeChangeRef.current?.(next);
  }, []);

  const closeRail = useCallback(() => {
    railModeRef.current = "closed";
    scopedSetters.current.setRailMode("closed");
    onRailModeChangeRef.current?.("closed");
  }, []);

  const registerAnchor = useCallback(
    (anchor: CommentAnchor, el: Element | null) => {
      if (!el) {
        delete anchorEls.current[anchor];
        return;
      }
      const registered = anchorEls.current[anchor];
      if (registered && registered !== el) {
        throw new Error(
          `Comment anchor "${anchor}" is registered by multiple elements`
        );
      }
      anchorEls.current[anchor] = el;
    },
    []
  );

  const getAnchorTop = useCallback((anchor: CommentAnchor): number | null => {
    if (externalAnchorTopRef.current)
      return externalAnchorTopRef.current(anchor);
    const resolved = resolveAnchorRef.current(
      anchor,
      Object.keys(anchorEls.current)
    );
    const el = resolved ? anchorEls.current[resolved] : null;
    const container = contentRef.current;
    if (!el || !container) return null;
    return (
      el.getBoundingClientRect().top - container.getBoundingClientRect().top
    );
  }, []);

  const scrollToAnchor = useCallback(
    (anchor: CommentAnchor, options: CommentScrollOptions = {}): boolean => {
      if (onScrollToAnchorRef.current)
        return onScrollToAnchorRef.current(anchor, options);
      const resolved = resolveAnchorRef.current(
        anchor,
        Object.keys(anchorEls.current)
      );
      const el = resolved ? anchorEls.current[resolved] : null;
      const container = contentRef.current;
      if (!el || !container) return false;
      const containerRect = container.getBoundingClientRect();
      const anchorRect = el.getBoundingClientRect();
      const offset = options.offset ?? 0;
      const top =
        options.block === "center"
          ? container.scrollTop +
            anchorRect.top -
            containerRect.top +
            anchorRect.height / 2 -
            container.clientHeight / 2 -
            offset
          : container.scrollTop + anchorRect.top - containerRect.top - offset;
      container.scrollTo({
        top: Math.max(0, top),
        behavior: options.behavior ?? "smooth",
      });
      return true;
    },
    []
  );

  // A focused rail with no anchor selected has nothing to show.
  useEffect(() => {
    if (railMode === "focused" && !focusedAnchor) closeRail();
  }, [closeRail, railMode, focusedAnchor]);

  const callbacks = useMemo<CommentCallbacks>(
    () => ({
      ...(onCreate ? { onCreate } : {}),
      ...(onReply ? { onReply } : {}),
      ...(onUpdateStatus ? { onUpdateStatus } : {}),
      ...(onClose ? { onClose } : {}),
      ...(onAcknowledge ? { onAcknowledge } : {}),
      ...(onAssign ? { onAssign } : {}),
      ...(onUpdateRating ? { onUpdateRating } : {}),
      ...(onDelete ? { onDelete } : {}),
      ...(onEdit ? { onEdit } : {}),
      ...(onEditReply ? { onEditReply } : {}),
      ...(onDeleteReply ? { onDeleteReply } : {}),
      ...(onCreateTodo ? { onCreateTodo } : {}),
      ...(onChecklistToggle ? { onChecklistToggle } : {}),
      ...(onMention ? { onMention } : {}),
      ...(onApplyProposal ? { onApplyProposal } : {}),
      ...(onRejectProposal ? { onRejectProposal } : {}),
      ...(onRequestRevision ? { onRequestRevision } : {}),
      ...(loadProposalDiff ? { loadProposalDiff } : {}),
    }),
    [
      onCreate,
      onReply,
      onUpdateStatus,
      onClose,
      onAcknowledge,
      onAssign,
      onUpdateRating,
      onDelete,
      onEdit,
      onEditReply,
      onDeleteReply,
      onCreateTodo,
      onChecklistToggle,
      onMention,
      onApplyProposal,
      onRejectProposal,
      onRequestRevision,
      loadProposalDiff,
    ]
  );
  const proposalCallbacks = useProposalCallbacks(callbacks) ?? NO_PROPOSAL_CALLBACKS;

  useLayoutEffect(() => {
    anchorStore.update(commentMeta, railMode, focusedAnchor, highlightAnchor);
  }, [anchorStore, commentMeta, railMode, focusedAnchor, highlightAnchor]);

  const [anchorActions] = useState<CommentAnchorActions>(() => ({
    focusAnchor,
    registerAnchor,
    scrollToAnchor,
    contentRef,
  }));

  const value = useMemo<CommentContextValue>(
    () => ({
      comments,
      config,
      callbacks,
      commentCounts,
      commentMeta,
      railMode,
      railHeaderActions,
      ...(loading !== undefined ? { loading } : {}),
      ...(error !== undefined ? { error } : {}),
      ...(onRetry ? { onRetry } : {}),
      focusedAnchor,
      focusAnchor,
      openCommentList,
      closeRail,
      registerAnchor,
      getAnchorTop,
      scrollToAnchor,
      contentRef,
      highlightAnchor,
      setHighlightAnchor,
    }),
    [
      comments,
      config,
      callbacks,
      commentCounts,
      commentMeta,
      railMode,
      railHeaderActions,
      loading,
      error,
      onRetry,
      focusedAnchor,
      focusAnchor,
      openCommentList,
      closeRail,
      registerAnchor,
      getAnchorTop,
      scrollToAnchor,
      highlightAnchor,
    ]
  );

  return (
    <CommentAnchorStoreContext.Provider value={anchorStore}>
      <CommentAnchorActionsContext.Provider value={anchorActions}>
        <CommentContext.Provider value={value}>
          <CommentProposalContext.Provider value={proposalCallbacks}>
            {children}
          </CommentProposalContext.Provider>
        </CommentContext.Provider>
      </CommentAnchorActionsContext.Provider>
    </CommentAnchorStoreContext.Provider>
  );
}
