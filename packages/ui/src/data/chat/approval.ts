import type { UIMessage } from "ai";
import { stripTrailingSlashes } from "../../lib/string";
import type { ChatModelRuntime, ChatUsageBreakdown } from "./types";

export type CaptainChatContext = {
  usedTokens: number;
  windowTokens: number;
  freePercent: number;
};

export type CaptainChatCost = {
  model?: string;
  inputCost?: number;
  outputCost?: number;
  reasoningCost?: number;
  cacheReadCost?: number;
  cacheWriteCost?: number;
  providerCostUSD?: number;
};

export type CaptainChatSession = {
  queueSupported?: boolean;
  id: string;
  revision?: number;
  messages: UIMessage[];
  providerSessionId?: string;
  runtime?: ChatModelRuntime;
  forkedFrom?: string;
  context?: CaptainChatContext;
  usage?: ChatUsageBreakdown;
  cost?: CaptainChatCost;
  backend?: string;
  executionMode?: string;
  model?: string;
};

export type ToolApprovalDecision = {
  sessionsApi: string;
  sessionId: string;
  approvalId: string;
  approved: boolean;
  reason?: string;
  updatedInput?: Record<string, unknown>;
};

type SessionFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export async function getChatSession(
  sessionsApi: string,
  sessionId: string,
  fetcher: SessionFetch = fetch,
): Promise<CaptainChatSession> {
  if (!sessionId.trim()) {
    throw new Error("A session id is required to load this chat.");
  }
  const endpoint = sessionEndpoint(sessionsApi, sessionId);
  const projection = stripTrailingSlashes(sessionsApi).endsWith("/api/v1/sessions") ? "?view=chat" : "";
  const response = await fetcher(endpoint + projection, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw await responseError("Chat session request", response);
  }
  const session = parseSession(await response.json());
  if (response.headers.get("X-Captain-Chat-Delivery") === "queue") session.queueSupported = true;
  return session;
}

export async function forkChatSession(
  sessionsApi: string,
  sessionId: string,
  fetcher: SessionFetch = fetch,
): Promise<CaptainChatSession> {
  if (!sessionId.trim()) {
    throw new Error("A session id is required to fork this chat.");
  }
  const response = await fetcher(
    `${sessionEndpoint(sessionsApi, sessionId)}/fork`,
    {
      method: "POST",
      headers: { Accept: "application/json" },
    },
  );
  if (!response.ok) {
    throw await responseError("Fork chat session", response);
  }
  return parseSession(await response.json());
}

export async function postToolApproval(
  decision: ToolApprovalDecision,
  fetcher: SessionFetch = fetch,
): Promise<CaptainChatSession> {
  if (!decision.sessionId.trim()) {
    throw new Error("A session id is required to resolve this tool approval.");
  }
  const endpoint = `${sessionEndpoint(
    decision.sessionsApi,
    decision.sessionId,
  )}/approvals/${encodeURIComponent(decision.approvalId)}`;
  const response = await fetcher(endpoint, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      approved: decision.approved,
      ...(decision.reason ? { reason: decision.reason } : {}),
      ...(decision.updatedInput ? { updatedInput: decision.updatedInput } : {}),
    }),
  });
  if (!response.ok) {
    throw await responseError("Tool approval", response);
  }
  return parseSession(await response.json());
}

export async function interruptChatSession(sessionsApi: string, sessionId: string) {
  const response = await fetch(`${sessionEndpoint(sessionsApi, sessionId)}/interrupt`, {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw await responseError("Interrupt", response);
}

export function sessionEndpoint(sessionsApi: string, sessionId: string): string {
  return `${stripTrailingSlashes(sessionsApi)}/${encodeURIComponent(sessionId)}`;
}

function parseSession(value: unknown): CaptainChatSession {
  if (
    typeof value !== "object" ||
    value === null ||
    !("id" in value) ||
    typeof value.id !== "string"
  ) {
    throw new Error("Captain chat session response is invalid.");
  }
  const messages = "messages" in value ? value.messages : [];
  if (!Array.isArray(messages)) {
    throw new Error("Captain chat session response is invalid.");
  }
  return { ...value, messages } as CaptainChatSession;
}

async function responseError(
  label: string,
  response: Response,
): Promise<Error> {
  const detail = (await response.text()).trim();
  return new Error(
    `${label} failed with status ${response.status}${
      detail ? `: ${detail}` : "."
    }`,
  );
}
