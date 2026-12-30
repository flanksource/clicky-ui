import { useCallback, useEffect, useRef, useState } from "react";
import type { UseChatHelpers } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { useLatest } from "../../hooks/use-latest";
import type { ChatProps } from "./Chat";
import type { ChatMessageMetadata, ChatModel, ChatUsageSummary } from "./types";
import { selectedChatModel } from "./Chat.runtime";
import {
  getChatSession,
  postToolApproval,
  type CaptainChatSession,
} from "./approval";
import { isForkSeedMessage } from "./fork-seed";
import {
  usageSnapshotFromMetadata,
  usageSnapshotFromSession,
} from "./usage-snapshot";

/** Assistant messages carry token usage + cost the backend rode on the finish
 *  part's `messageMetadata`. */
type ChatUIMessage = UIMessage<ChatMessageMetadata>;

type SessionOptions = {
  props: ChatProps;
  chat: UseChatHelpers<ChatUIMessage>;
  models: ChatModel[];
  invalidateSession: () => void;
};

function settledUsage(
  last: ChatUIMessage | undefined,
  models: ChatModel[],
  messageCount: number,
) {
  const meta = last?.metadata;
  if (!meta) return null;
  const settledModel = meta.model
    ? selectedChatModel(models, { id: meta.model, model: meta.model })
    : undefined;
  return usageSnapshotFromMetadata(meta, {
    modelLabel: settledModel?.label,
    messageCount,
  });
}

function useSessionUsage({
  props: { onUsage },
  chat: { messages, status, setMessages },
  models,
}: SessionOptions) {
  const setMessagesRef = useLatest(setMessages);
  const [usage, setUsage] = useState<ChatUsageSummary | null>(null);
  const hydratedUsageRef = useRef<ChatUsageSummary | null>(null);
  const hydratedAssistantRef = useRef<ChatUIMessage | undefined>(undefined);

  const applySession = useCallback(
    (session?: CaptainChatSession) => {
      if (!session) {
        hydratedUsageRef.current = null;
        hydratedAssistantRef.current = undefined;
        setUsage(null);
        setMessagesRef.current([]);
        return;
      }
      const snapshot = usageSnapshotFromSession(session);
      hydratedUsageRef.current = snapshot;
      hydratedAssistantRef.current = [...session.messages]
        .reverse()
        .find((message) => message.role === "assistant") as
        | ChatUIMessage
        | undefined;
      setUsage(snapshot);
      setMessagesRef.current(session.messages as ChatUIMessage[]);
    },
    [setMessagesRef],
  );

  // Surface a usage snapshot after each settled assistant turn. The backend
  // rides usage/cost on the finish part's messageMetadata; we read it off the
  // last assistant message, preserving provider context independently of billing.
  const onUsageRef = useLatest(onUsage);
  useEffect(() => {
    if (status !== "ready") return;
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    if (
      hydratedUsageRef.current &&
      last?.id === hydratedAssistantRef.current?.id &&
      last?.metadata === hydratedAssistantRef.current?.metadata
    ) {
      setUsage(hydratedUsageRef.current);
      onUsageRef.current?.(hydratedUsageRef.current);
      return;
    }
    const snapshot = settledUsage(last, models, messages.length);
    setUsage(snapshot);
    if (snapshot) onUsageRef.current?.(snapshot);
  }, [messages, models, status, onUsageRef]);

  return { usage, applySession };
}

export function useChatSession(options: SessionOptions) {
  const {
    props: { threadId, sessionsApi, onSessionHydrated, onMessageCountChange },
    chat: { messages },
    invalidateSession,
  } = options;
  const { usage, applySession } = useSessionUsage(options);
  const [queueThread, setQueueThread] = useState<string>();
  const [approvalError, setApprovalError] = useState<Error | undefined>();
  const [approvalsInFlight, setApprovalsInFlight] = useState(
    () => new Map<string | undefined, number>(),
  );
  const activeThreadRef = useLatest(threadId);
  const onMessageCountChangeRef = useLatest(onMessageCountChange);
  const onSessionHydratedRef = useLatest(onSessionHydrated);
  const hydrateSession = useCallback(
    (session: CaptainChatSession) => {
      applySession(session);
      onSessionHydratedRef.current?.(session);
    },
    [applySession, onSessionHydratedRef],
  );

  useEffect(() => {
    if (!sessionsApi || !threadId) return;
    let cancelled = false;
    setQueueThread(undefined);
    setApprovalError(undefined);
    applySession();
    void getChatSession(sessionsApi, threadId)
      .then((session) => {
        if (cancelled) return;
        if (session.id !== threadId) {
          throw new Error(
            `Captain chat session response ID "${session.id}" does not match requested session "${threadId}".`,
          );
        }
        if (session.queueSupported) setQueueThread(session.id);
        hydrateSession(session);
      })
      .catch((cause) => {
        if (cancelled) return;
        setApprovalError(
          cause instanceof Error ? cause : new Error(String(cause)),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [applySession, sessionsApi, threadId, hydrateSession]);

  useEffect(() => {
    onMessageCountChangeRef.current?.(
      messages.filter((message) => !isForkSeedMessage(message)).length,
    );
  }, [messages, onMessageCountChangeRef]);

  const resolveToolApproval = async (
    id: string,
    approved: boolean,
    reason?: string,
    updatedInput?: Record<string, unknown>,
  ) => {
    const approvalThreadId = threadId;
    setApprovalError(undefined);
    setApprovalsInFlight((counts) =>
      new Map(counts).set(
        approvalThreadId,
        (counts.get(approvalThreadId) ?? 0) + 1,
      ),
    );
    try {
      if (!sessionsApi) {
        throw new Error(
          "A Captain sessions API is required to resolve tool approvals.",
        );
      }
      const session = await postToolApproval({
        sessionsApi,
        sessionId: approvalThreadId ?? "",
        approvalId: id,
        approved,
        ...(reason ? { reason } : {}),
        ...(updatedInput ? { updatedInput } : {}),
      });
      if (activeThreadRef.current !== approvalThreadId) return;
      if (session.id !== approvalThreadId) {
        throw new Error(
          `Captain chat session response ID "${session.id}" does not match active session "${approvalThreadId ?? ""}".`,
        );
      }
      invalidateSession();
      applySession(session);
    } catch (cause) {
      if (activeThreadRef.current !== approvalThreadId) return;
      setApprovalError(
        cause instanceof Error ? cause : new Error(String(cause)),
      );
    } finally {
      setApprovalsInFlight((counts) => {
        const count = counts.get(approvalThreadId);
        if (count === undefined || count < 1) {
          throw new Error("Tool approval completed without a pending request.");
        }
        const next = new Map(counts);
        if (count === 1) next.delete(approvalThreadId);
        else next.set(approvalThreadId, count - 1);
        return next;
      });
    }
  };

  const approving = (approvalsInFlight.get(threadId) ?? 0) > 0;
  const paused =
    approving ||
    !!messages
      .at(-1)
      ?.parts.some(
        (part) => "state" in part && part.state === "approval-requested",
      );
  return {
    usage,
    hydrateSession,
    approvalError,
    setApprovalError,
    approving,
    paused,
    queueApi: queueThread === threadId ? (sessionsApi ?? null) : null,
    resolveToolApproval,
  };
}
