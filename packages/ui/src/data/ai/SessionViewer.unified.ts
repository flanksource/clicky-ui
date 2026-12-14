// ── Unified session message schema (captain pkg/session) ─────────────────────
// The canonical session model GET /api/captain/sessions/{id} serves: each
// Message carries typed content Parts (text, reasoning, tool, file) plus an
// optional transcript Provenance. Mirrors github.com/flanksource/captain
// pkg/session {Message, Part, Provenance}. The viewer normalizes these into the
// same SessionEvent rows as the legacy SessionEntry log (see SessionViewer.model).

import type { ApprovalRequest } from "./approval-request";

/** Transcript fields the AI SDK part shape lacks; rides on a message. */
export interface SessionProvenance {
  timestamp?: string;
  cwd?: string;
  /** "claude" or "codex". */
  source?: string;
  model?: string;
  reasoningEffort?: string;
  gitBranch?: string;
  uuid?: string;
  parentUuid?: string;
  sessionId?: string;
  agentId?: string;
  /** Set on a synthetic assistant message written when an API request failed. */
  apiErrorStatus?: number;
}

/** One content block of a Message (AI SDK v6 UIPart + tool fields). */
export interface SessionUIPart {
  /** "text" | "reasoning" | "file" | "dynamic-tool" | "tool-<name>". */
  type: string;
  text?: string;
  mediaType?: string;
  url?: string;
  filename?: string;
  attachmentId?: string;
  toolName?: string;
  toolCallId?: string;
  state?: string;
  /** Already-parsed JSON (the server embeds it, not a string). */
  input?: unknown;
  output?: unknown;
  data?: unknown;
  approval?: SessionApproval;
  pending?: boolean;
  estimatedCost?: { cost: SessionCost; sharedCalls: number };
}

/** One message in a session (AI SDK v6 UIMessage + provenance). */
export interface SessionUIMessage {
  id?: string;
  role: string;
  parts: SessionUIPart[];
  turnId?: string;
  provenance?: SessionProvenance;
  raw?: unknown;
  /** Synthesised from a prompt run before its transcript exists; the
   *  transcript's own messages replace it under different ids. */
  placeholder?: boolean;
}

export interface SessionApproval {
  id: string;
  pending?: boolean;
  approved?: boolean;
  reason?: string;
}

export interface SessionGitState {
  branch?: string;
  commit?: string;
  worktree?: string;
  diff?: string;
}

export interface SessionUsage {
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  totalTokens?: number;
}

export interface SessionCost extends SessionUsage {
  model?: string;
  inputCost?: number;
  outputCost?: number;
  reasoningCost?: number;
  cacheReadCost?: number;
  cacheWriteCost?: number;
}

export interface SessionContext {
  usedTokens?: number;
  windowTokens?: number;
  freePercent: number;
}

export interface SessionBudget {
  used?: number;
  total?: number;
  remaining?: number;
  updatedAt?: string;
}

export interface SessionCapabilities {
  tools?: string[];
  pendingMcpServers?: string[];
  agents?: string[];
  skills?: string[];
}

export interface SessionMetadataEvent {
  type: string;
  scope?: string;
  turnId?: string;
  timestamp?: string;
  uuid?: string;
  data?: Record<string, unknown>;
}

export interface SessionTurn {
  id: string;
  index: number;
  startedAt?: string;
  endedAt?: string;
  stopReason?: string;
  model?: string;
  modelProvider?: string;
  mode?: string;
  reasoningEffort?: string;
  status?: string;
  error?: string;
  messageIds?: string[];
  usage?: SessionUsage;
  cost?: SessionCost;
  context?: SessionContext;
  budget?: SessionBudget;
  eventCount?: number;
  events?: SessionMetadataEvent[];
}

export interface SessionAgent {
  id?: string;
  parentId?: string;
  type?: string;
  desc?: string;
  isRoot?: boolean;
  historyFile?: string;
  children?: SessionAgent[];
  usage?: SessionUsage;
  cost?: SessionCost;
}

export interface SessionChangedFiles {
  read?: string[];
  written?: string[];
}

export interface SessionPlanEvent {
  kind: "enter" | "exit" | "write" | "denied" | string;
  timestamp?: string;
  reason?: string;
}

export interface SessionPlan {
  path?: string;
  slug?: string;
  content?: string;
  explicit?: boolean;
  events?: SessionPlanEvent[];
}

export interface SessionDenial {
  toolUseId?: string;
  tool?: string;
  reason?: string;
}

export interface SessionApprovalStats {
  approved?: number;
  denied?: number;
  pending?: number;
  cancelled?: number;
  expired?: number;
  denials?: SessionDenial[];
}

/** One pending or resolved tool-approval gate on a prompt run — the row shape
 *  `session.requests[]` carries (captain pkg/session Request, kind
 *  "tool_approval"). A `pending` row with no matching transcript part is the
 *  only signal an approval brokered outside the in-process chat (e.g. by an
 *  external dashboard) ever gets — panels must key off this array directly,
 *  never off transcript parts. */
export interface SessionApprovalRequest {
  id: string;
  promptRunId?: string;
  toolCallId?: string;
  kind: string;
  state: "pending" | "approved" | "denied" | "cancelled" | "expired";
  tool: string;
  input?: unknown;
  /** The typed approval request (captain `api.ApprovalRequest`) when the broker
   *  stored one; absent on rows that predate typed approvals. */
  request?: ApprovalRequest;
  requestedBy?: string;
  createdAt?: string;
  expiresAt?: string;
  resolvedAt?: string;
}

export interface SessionHealth {
  kind: string;
  severity: string;
  message: string;
}

export interface SessionLiveProcess {
  pid?: number;
  status?: string;
  active: boolean;
  cpuPercent?: number;
  memoryPercent?: number;
  startedAt?: string;
  cwd?: string;
  command?: string;
}

/** captain `session.LiveHook`: captain-hook's per-session state file. */
export interface SessionHookState {
  stateFile: string;
  /** The recorded PID still runs with the recorded start time. */
  alive: boolean;
  pid?: number;
  processStartedAt?: string;
  /** Claude's messaging socket is known (the token is never sent). */
  socket: boolean;
  waiterArmed: boolean;
  waiter?: { pid: number; armedAt: string; expiresAt: string };
  surface?: {
    surfaceId?: string;
    surfaceRef?: string;
    workspaceId?: string;
    workspace?: string;
    title?: string;
  };
  turns?: { count: number; lastEvent?: string; lastTurnAt?: string };
  stats?: { costUsd?: number; tokens?: number; at: string };
  lineage?: {
    parentSessionId?: string;
    rootSessionId?: string;
    previousSessionIds?: string[];
    subagents?: string[];
  };
  launch?: unknown;
  /** Opaque per-owner data, e.g. `gavel` thread links. */
  metadata?: Record<string, unknown>;
  /** Captain-owned messages by state: queued, delivered, read. */
  inbox?: Partial<Record<"queued" | "delivered" | "read", number>>;
  updatedAt: string;
  endedAt?: string;
}

/** captain `session.TranscriptWindow`: the full transcript behind a windowed read. */
export interface SessionTranscriptWindow {
  messages: number;
  events: number;
  toolCalls: number;
}

export interface UnifiedSessionInput {
  id?: string;
  detailAvailable?: boolean;
  detailSource?: Record<string, string>;
  /** Monotonic aggregate revision; a follow stream's `state` frame carrying a
   *  higher one means aggregate facets (plan, approvals, …) changed. */
  revision?: number;
  /** captain lifecycle: created, running, succeeded, partial, failed,
   *  cancelled, interrupted, completed. */
  lifecycleStatus?: string;
  activityState?: string;
  source?: string;
  executionMode?: string;
  project?: string;
  cwd?: string;
  slug?: string;
  title?: string;
  initialPrompt?: string;
  version?: string;
  provider?: string;
  modelMode?: string;
  model?: string;
  reasoningEffort?: string;
  /** Last permission mode recorded in the transcript (absent for e.g. codex sessions). */
  permissionMode?: string;
  historyFile?: string;
  git?: SessionGitState;
  startedAt?: string;
  endedAt?: string;
  usage?: SessionUsage;
  cost?: SessionCost;
  toolCosts?: SessionCost[];
  messages?: SessionUIMessage[];
  /** The whole transcript's counts, present only when the read was windowed
   *  (`?tail=`, `?before=`) and so returned fewer rows than these. */
  window?: SessionTranscriptWindow;
  turns?: SessionTurn[];
  capabilities?: SessionCapabilities;
  budget?: SessionBudget;
  context?: SessionContext;
  events?: SessionMetadataEvent[];
  root?: SessionAgent;
  agents?: SessionAgent[];
  files?: SessionChangedFiles;
  plan?: SessionPlan;
  approvals?: SessionApprovalStats;
  requests?: SessionApprovalRequest[];
  health?: SessionHealth[];
  live?: SessionLiveProcess;
  /** captain-hook's state file, when the session has one. */
  hook?: SessionHookState;
  prompt?: unknown;
  structuredOutput?: unknown;
  verifications?: Array<{
    iteration: number;
    report: import("../verification/verify-report").VerifyReport;
    sourceSessionId?: string;
  }>;
}
