import type { CommentScreenshotCapture, TableCell, TextQuote } from "./annotation-types";
import type { CommentVocabulary, CommentVocabularyItem } from "./comment-vocabulary";
import type { ReactNode } from "react";
import type { StaticIconComponent } from "../data/Icon";
import type { GitDiffPayload } from "../data/git/types";

/** Semantic tone driving a status/facet color (maps onto Badge tones). */
export type CommentTone =
  | "default"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "neutral";

/** Product lifecycle stage represented by one or more stored statuses. */
export type CommentStatusStage = "active" | "resolved" | "closed";

/** A single selectable status (e.g. "open", "resolved"). Consumer-defined. */
export type CommentStatusConfig = {
  /** Stable value stored on a comment's `status`. */
  value: string;
  /** Human label shown in menus and badges. */
  label: string;
  /** Color tone for the status chip. */
  tone?: CommentTone;
  /** Optional leading glyph. */
  icon?: string | StaticIconComponent;
  /** Lifecycle stage used by review queues and status actions. */
  stage?: CommentStatusStage;
  /**
   * Whether this status counts as "unresolved/open" — drives progress tallies
   * and which groups start expanded. Defaults to false.
   */
  unresolved?: boolean;
};

/** One option of a generic facet (e.g. a "category" value). */
export type CommentFacetOption = {
  value: string;
  label: string;
  tone?: CommentTone;
  /** Compact glyph for the collapsed card (e.g. "BS" for a category). */
  short?: string;
};

/**
 * A generic, consumer-supplied classification axis. Replaces the financial
 * category/severity vocabulary — any app declares its own facets.
 */
export type CommentFacet = {
  /** Key into `Comment.facets`. */
  key: string;
  label: string;
  options: CommentFacetOption[];
  /** Allow several values to be selected at once in the filter bar. */
  multiple?: boolean;
};

export type CommentMentionKind = "user" | "agent";

/** A person or agent that can be @-mentioned in the composer. */
export type CommentMentionable = {
  id: string;
  name: string;
  /** Image URL for `kind: "user"`. */
  avatar?: string;
  kind: CommentMentionKind;
  /** Glyph override for `kind: "agent"`. */
  icon?: string | StaticIconComponent;
};

/** A resolved mention emitted when a comment referencing a mentionable is posted. */
export type CommentMention = {
  id: string;
  name: string;
  kind: CommentMentionKind;
};

/** A labelled group of reference chips (e.g. linked ids). */
export type CommentRefGroup = {
  label: string;
  items: string[];
  /** Render items in a monospace font. */
  mono?: boolean;
};

/** One item of a generic checklist; `status` cycles through `checklistStatusCycle`. */
export type CommentChecklistItem = {
  label: string;
  status: string;
};

export type CommentAuthor = {
  id?: string;
  name: string;
  /** Runtime identity when the author's display name differs from its model. */
  model?: string;
  effort?: string;
  kind?: CommentMentionKind;
  avatar?: string;
  /** Glyph override for `kind: "agent"` authors. */
  icon?: string | StaticIconComponent;
  /** The agent that posted on `name`'s behalf, when another agent wrote the text. */
  via?: string;
  /** The session that produced the text, so the run can be inspected later. */
  sessionId?: string;
  /** AI response cost in USD for producing the text. */
  cost?: number;
};

/**
 * An opaque anchor key locating a comment within a document. Not a JSON path —
 * any stable string a consumer registers via the provider. `null`/absent means
 * document-level.
 */
export type CommentAnchor = string;

/** Binary review signal attached to a root comment. */
export type CommentRating = "positive" | "negative";
export type CommentReviewDecision =
  | "approved"
  | "rejected"
  | "revision_requested";

/** Anchor key reserved for document-level (un-anchored) comments. */
export const DOCUMENT_ANCHOR = "__document__";

export type CommentAgentRunState = "queued" | "sent" | "done" | "error";

/**
 * A root handed to an agent session. Hosts may share one session between many
 * roots; the library only carries the record so a host can render it.
 */
export type CommentAgentRun = {
  /** Absent when the hand-off failed before a session existed. */
  sessionId?: string;
  /** ISO-8601 time the hand-off was requested. */
  requestedAt: string;
  state: CommentAgentRunState;
  /** Why the hand-off failed; present only when `state` is `error`. */
  error?: string;
  /** Host label for where the root went, and how it was delivered, when not the host's default session. */
  target?: { label: string; channel?: string };
  /** ISO-8601 time the agent first replied in the thread; hosts derive it from the thread's replies. */
  repliedAt?: string;
};

export type CommentProposalState =
  | "proposed"
  | "applied"
  | "staged"
  | "rejected"
  | "revision_requested"
  | "superseded";

/** One file touched by a proposed patch. */
export type CommentProposalFile = {
  path: string;
  additions: number;
  deletions: number;
};

/**
 * A Git patch or a file suggestion based on a source checksum.
 * Only a `proposed` one can be acted on. The diff is fetched on
 * demand via `CommentCallbacks.loadProposalDiff`.
 */
export type CommentProposal = {
  base: string;
  files: CommentProposalFile[];
  /** Who applied, staged, rejected or asked for revisions. */
  decidedBy?: CommentAuthor;
  /** ISO-8601 time of that decision. */
  decidedAt?: string;
  /** The rejection reason or revision request. */
  feedback?: string;
} & (
  | { kind?: "git"; ref: string; commit: string; state: CommentProposalState }
  | { kind: "file"; state: Exclude<CommentProposalState, "staged"> }
);

/** A single comment. Replies set `parentId`; roots leave it null. */
export type Comment = {
  /** Transient delivery state supplied by an optimistic host. Never persisted as a workflow status. */
  submission?: { state: "sending" | "failed"; error?: string };
  id: string;
  body: string;
  /** ISO-8601 creation time. */
  createdAt: string;
  /** ISO-8601 last-update time. */
  updatedAt?: string;
  author: CommentAuthor | null;
  /** Key into the configured statuses; roots only. */
  status?: string;
  /** Parent comment id when this is a reply. */
  parentId?: string | null;
  /** For flat threads, the message answered within the thread grouped by parentId. */
  replyToId?: string;
  /** Where the comment is anchored; null/absent = document-level. */
  anchor?: CommentAnchor | null;
  /** The exact words a patch-anchored (`r:`) root was written on, which the host stores beside the patch; roots only. */
  quote?: TextQuote;
  /** The table cell a patch-anchored (`r:`) root was written on, stored beside the patch like `quote`; roots only. */
  cell?: TableCell;
  /** Optional positive/negative review signal; roots only. */
  rating?: CommentRating;
  /** Human decision on an opted-in playground review element; roots only. */
  reviewDecision?: CommentReviewDecision;
  /** ISO-8601 time when a human closed the resolved comment. */
  closedAt?: string;
  /** Human who closed the comment. */
  closedBy?: CommentAuthor;
  /** Who holds the thread while it is being worked on; roots only. */
  assignee?: CommentAuthor;
  /** ISO-8601 time when `acknowledgedBy` picked the thread up; absent while merely assigned. */
  acknowledgedAt?: string;
  /** Who acknowledged the thread. */
  acknowledgedBy?: CommentAuthor;
  /** The agent-session hand-off for this thread; roots only. */
  agentRun?: CommentAgentRun;
  /** facet.key → selected option value. */
  facets?: Record<string, string>;
  vocabularyRefs?: CommentVocabularyItem[];
  refs?: CommentRefGroup[];
  checklist?: CommentChecklistItem[];
  /** A patch proposed by this reply; replies only. */
  proposal?: CommentProposal;
};

/** Payload for creating a new root comment. */
export type CommentCreateInput = {
  body: string;
  anchor?: CommentAnchor | null;
  /**
   * The exact selected words, stored beside a patch (`r:`) anchor's lines (never
   * inside the anchor): it must lie in those lines, and only sharpens the highlight.
   */
  quote?: TextQuote;
  /** The table cell the selection lies in, stored beside a patch (`r:`) anchor whose one line is its row. */
  cell?: TableCell;
  rating?: CommentRating;
  reviewDecision?: CommentReviewDecision;
  facets?: Record<string, string>;
  mentions?: CommentMention[];
  /** Hand the new root straight to someone, e.g. when a finding is assigned. */
  assignee?: CommentAuthor;
  /**
   * The `config.targets` entry explicitly picked from the composer's target
   * menu. An `@name` typed into the body is never turned into a target here:
   * the host receives the plain body and resolves the mention itself.
   */
  target?: CommentMention;
  /** A capture of the anchored region, set by the built-in "Post with screenshot" variant. */
  screenshot?: CommentScreenshotCapture;
};

export type CommentCreateAction = { id: string; label: string };

/** Payload for replying to a comment. */
export type CommentReplyInput = {
  parentId: string;
  body: string;
  anchor?: CommentAnchor | null;
  mentions?: CommentMention[];
};

/**
 * Controlled callbacks. The components own no data fetching; the consumer
 * performs the mutation and feeds the updated `comments` back in.
 */
export type CommentCallbacks = {
  onCreate?: (
    input: CommentCreateInput,
    actionId?: string,
  ) => void | Promise<void>;
  onReply?: (input: CommentReplyInput) => void | Promise<void>;
  onUpdateStatus?: (id: string, status: string) => void | Promise<void>;
  /** Human-only transition from active or resolved to closed. */
  onClose?: (id: string) => void | Promise<void>;
  /** Claim an unassigned active root for the current user or agent. */
  onAcknowledge?: (id: string) => void | Promise<void>;
  /** Hand an active root to `assignee`, or return it to unassigned with `null`. */
  onAssign?: (
    id: string,
    assignee: CommentAuthor | null,
  ) => void | Promise<void>;
  onUpdateRating?: (id: string, rating: CommentRating) => void | Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
  /** Replace the body of root `id`. Presence adds an Edit action to each root. */
  onEdit?: (id: string, body: string) => void | Promise<void>;
  /** Replace the body of reply `messageId` in thread `rootId`. Presence adds an Edit action to each reply. */
  onEditReply?: (
    rootId: string,
    messageId: string,
    body: string,
  ) => void | Promise<void>;
  /** Delete reply `messageId` from thread `rootId`. Presence routes a reply's Delete here instead of `onDelete`. */
  onDeleteReply?: (
    rootId: string,
    messageId: string,
  ) => void | Promise<void>;
  /** Turn a thread (the root first, then its replies in order) into a todo. Presence adds "Create todo" to each root. */
  onCreateTodo?: (thread: readonly Comment[]) => void | Promise<void>;
  onChecklistToggle?: (
    id: string,
    index: number,
    next: string,
  ) => void | Promise<void>;
  /** Fired when a posted comment references a mentionable. */
  onMention?: (mention: CommentMention, context: { body: string }) => void;
  /** Apply a proposed patch to the working tree, or stage it in the index. */
  onApplyProposal?: (
    commentId: string,
    mode: "apply" | "stage",
  ) => void | Promise<void>;
  /** Reject a proposed patch, optionally saying why. */
  onRejectProposal?: (
    commentId: string,
    reason?: string,
  ) => void | Promise<void>;
  /** Ask the proposer to revise; `feedback` is required. */
  onRequestRevision?: (
    commentId: string,
    feedback: string,
  ) => void | Promise<void>;
  /** Fetch a proposal's unified diff when its card is first expanded. */
  loadProposalDiff?: (commentId: string) => Promise<GitDiffPayload>;
};

/** The slice of {@link CommentCallbacks} a proposal card acts through. */
export type CommentProposalCallbacks = Pick<
  CommentCallbacks,
  | "onApplyProposal"
  | "onRejectProposal"
  | "onRequestRevision"
  | "loadProposalDiff"
>;

/**
 * Where the host sends a new comment that names no target: `label` names it,
 * `layer` names the settings layer whose rule says so, `description` says why.
 */
export type CommentDefaultDelivery = { label: string; layer?: string; description?: string };

/** Static configuration shared across the comment components. */
export type CommentConfig = {
  /** Selectable statuses; the first `unresolved` one is the default for new comments. */
  vocabulary?: CommentVocabulary;
  statuses: CommentStatusConfig[];
  /** Classification axes (category/severity/etc.). */
  facets?: CommentFacet[];
  /** People/agents available for @-mention. */
  mentionables?: CommentMentionable[];
  /** People/agents a root can be assigned to; the Assign menu lists exactly these. */
  assignees?: CommentMentionable[];
  /** Restrict editing to eligible threads even when edit callbacks are available. */
  canEditThread?: (root: Comment) => boolean;
  /** Opt into direct replies to eligible messages. By default replies address the thread root. */
  canReplyTo?: (message: Comment, root: Comment) => boolean;
  /**
   * Where a new comment can be sent (e.g. an agent session or runtime). The
   * composer offers them in its target picker and @-completion, and posts the
   * chosen one as `CommentCreateInput.target`; the host decides what sending means.
   */
  targets?: CommentMentionable[];
  /**
   * Where a new comment goes when it names no target: the host's rule for this
   * page, previewed in the target picker and stated under the root composer
   * while a rule is enabled. A reply is delivered only when it names an
   * `@target`, so the reply input never states it. `null` says it is not delivered;
   * unset says the host does not know (or does not deliver comments).
   */
  defaultDelivery?: CommentDefaultDelivery | null;
  /** Optional host-rendered delivery preview for the current root draft. */
  renderDeliveryPreview?: (draft: { body: string; target?: CommentMention }) => ReactNode;
  /** Status values a checklist item cycles through on click. */
  checklistStatusCycle?: string[];
};

/** Aggregate metadata for one anchor, derived from the comment list. */
export type CommentAnchorMeta = {
  count: number;
  authors: string[];
  latestStatus?: string;
};

/** Selected filter state for the filter bar / `applyCommentFilters`. */
export type CommentFilters = {
  /** Selected status values; empty = all statuses. */
  statuses: Set<string>;
  /** facet.key → selected option values; empty set = all values for that facet. */
  facets: Record<string, Set<string>>;
  /** Restrict to an author kind, or "all". */
  authorKind?: CommentMentionKind | "all";
};

/** Optional renderers passed down to a card. */
export type CommentRenderOptions = {
  /** Custom comment-body renderer (e.g. full Markdown). Defaults to CommentMarkdown. */
  renderBody?: (body: string) => ReactNode;
};

/** A domain-free default status set: open / in progress / resolved / closed. */
export const DEFAULT_COMMENT_STATUSES: CommentStatusConfig[] = [
  {
    value: "open",
    label: "Open",
    tone: "info",
    unresolved: true,
    stage: "active",
  },
  {
    value: "in_progress",
    label: "In progress",
    tone: "warning",
    unresolved: true,
    stage: "active",
  },
  {
    value: "resolved",
    label: "Resolved",
    tone: "success",
    stage: "resolved",
  },
  { value: "closed", label: "Closed", tone: "neutral", stage: "closed" },
];

/** Default checklist status cycle used when a consumer omits one. */
export const DEFAULT_CHECKLIST_CYCLE = ["open", "in_progress", "done"];
