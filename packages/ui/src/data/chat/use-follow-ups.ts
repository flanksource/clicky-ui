import { stripTrailingSlashes } from "../../lib/string";
import { useCallback, useEffect, useRef, useState } from "react";
import { generateId } from "ai";
import { useLatest } from "../../hooks/use-latest";
import type { ChatStatus, FileUIPart } from "./types";
import {
  getChatSession,
  interruptChatSession,
  sessionEndpoint,
  type CaptainChatSession,
} from "./approval";
import { sessionSubmitVariant } from "../ai/sessionSubmitVariant";
import type { SessionChatQueuedMessage } from "../ai/SessionChatComposer";

type State = {
  status: string;
  turnId: string;
  queued: SessionChatQueuedMessage[];
  error?: string;
  revision?: string;
};
type Snapshot = { state: State; capabilities: { steer: boolean } };
type Options = {
  threadId: string | undefined;
  sessionsApi: string | null;
  body: Record<string, unknown> | undefined;
  status: ChatStatus;
  paused: boolean;
  approving: boolean;
  sendMessage: (message: {
    text: string;
    files: FileUIPart[];
  }) => Promise<void>;
  stop: () => Promise<void>;
  onSession: (session: CaptainChatSession) => void;
  onAccepted?: (() => void) | undefined;
};

function needsHydration(previous: State | undefined, next: State) {
  return (
    !previous ||
    previous.revision !== next.revision ||
    (previous.status !== "idle" && next.status === "idle") ||
    previous.queued.length > next.queued.length
  );
}

// Captain's queue inherits the running turn's controls and cannot accept overrides.
function requiresDirectSend(body: Options["body"]) {
  return (
    body?.permissionMode !== undefined ||
    body?.budget !== undefined ||
    body?.toolPolicy !== undefined
  );
}

function followUpEndpoint(
  sessionsApi: Options["sessionsApi"],
  threadId: Options["threadId"],
) {
  const endpoint =
    sessionsApi && threadId
      ? sessionEndpoint(sessionsApi, threadId)
      : undefined;
  const query =
    sessionsApi &&
    stripTrailingSlashes(sessionsApi).endsWith("/api/v1/sessions")
      ? "?view=chat"
      : "";
  return { endpoint, query };
}

function startPolling(poll: () => Promise<number>) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  async function tick() {
    const delay = await poll();
    if (!stopped) timer = setTimeout(tick, delay);
  }
  void tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

function useQueueSnapshot(options: Options) {
  const { threadId, sessionsApi, status, approving } = options;
  const { endpoint, query } = followUpEndpoint(sessionsApi, threadId);
  const [observation, setObservation] = useState<{
    endpoint: string;
    data: Snapshot;
  }>();
  const snapshot =
    observation?.endpoint === endpoint ? observation?.data : undefined;
  const [failure, setFailure] = useState<{
    endpoint: string | undefined;
    error: Error;
  }>();
  const [pollFailure, setPollFailure] = useState<{
    endpoint: string;
    error: Error;
  }>();
  const actionError =
    failure?.endpoint === endpoint ? failure?.error : undefined;
  const pollError =
    pollFailure?.endpoint === endpoint ? pollFailure?.error : undefined;
  const setError = useCallback(
    (error?: Error) => {
      setFailure(error ? { endpoint, error } : undefined);
    },
    [endpoint],
  );
  const [refresh, setRefresh] = useState(0);
  const latest = useLatest(options);
  const lastState = useRef<State | undefined>(undefined);
  const lastError = useRef<string | undefined>(undefined);
  const generation = useRef(0);
  const local = status === "streaming" || status === "submitted";
  useEffect(() => {
    lastState.current = undefined;
    lastError.current = undefined;
  }, [endpoint]);

  useEffect(() => {
    if (!endpoint || !sessionsApi || !threadId) return;
    let cancelled = false;
    const stopPolling = startPolling(async () => {
      const requestGeneration = generation.current;
      let delay = 3000;
      try {
        const response = await fetch(endpoint + "/chat" + query, {
          cache: "no-store",
        });
        if (!response.ok) throw new Error(await response.text());
        const data: Snapshot = await response.json();
        if (
          !Array.isArray(data.state?.queued) ||
          typeof data.capabilities?.steer !== "boolean"
        )
          throw new Error("Invalid session chat state");
        if (cancelled) return delay;
        const previous = lastState.current;
        if (data.state.error && data.state.error !== lastError.current)
          setError(new Error(data.state.error));
        lastError.current = data.state.error;
        setObservation({ endpoint, data });
        setPollFailure(undefined);
        if (data.state.status !== "idle" || local) delay = 750;
        if (approving || status !== "ready") return delay;
        if (needsHydration(previous, data.state)) {
          const session = await getChatSession(sessionsApi, threadId);
          if (
            cancelled ||
            requestGeneration !== generation.current ||
            latest.current.approving ||
            latest.current.status !== "ready"
          )
            return delay;
          if (session.id !== threadId)
            throw new Error(
              "Session changed while refreshing the conversation",
            );
          latest.current.onSession(session);
        }
        lastState.current = data.state;
      } catch (cause) {
        if (!cancelled)
          setPollFailure({
            endpoint,
            error: cause instanceof Error ? cause : new Error(String(cause)),
          });
      }
      return delay;
    });
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [
    endpoint,
    threadId,
    sessionsApi,
    query,
    local,
    status,
    approving,
    refresh,
    latest,
    setError,
  ]);

  return {
    snapshot,
    error: actionError ?? pollError,
    clearError: () => {
      setError(undefined);
      setPollFailure(undefined);
    },
    setError,
    endpoint,
    query,
    local,
    latest,
    invalidateSession: () => {
      generation.current++;
    },
    refresh: () => setRefresh((n) => n + 1),
  };
}

function followUpDelivery(
  options: Options,
  { endpoint, snapshot, local }: ReturnType<typeof useQueueSnapshot>,
) {
  const active =
    local ||
    snapshot?.state.status === "running" ||
    snapshot?.state.status === "starting";
  const queue = !!endpoint && (active || options.paused);
  const blocked = queue && requiresDirectSend(options.body);
  return { active, queue, blocked };
}

export function useFollowUps(options: Options) {
  const { threadId, sessionsApi, status, paused, body } = options;
  const state = useQueueSnapshot(options);
  const { active, queue, blocked } = followUpDelivery(options, state);
  const {
    snapshot,
    error,
    setError,
    endpoint,
    query,
    local,
    latest,
    invalidateSession,
    refresh,
  } = state;

  async function action(run: () => Promise<void>) {
    try {
      await run();
      if (latest.current.threadId === threadId) {
        setError(undefined);
        refresh();
      }
      return true;
    } catch (cause) {
      if (latest.current.threadId === threadId)
        setError(cause instanceof Error ? cause : new Error(String(cause)));
      return false;
    }
  }

  function post(payload: Record<string, unknown>) {
    return action(async () => {
      if (!endpoint) throw new Error("A session is required to queue a prompt");
      const response = await fetch(endpoint + "/message" + query, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(await response.text());
    });
  }
  return {
    messages: snapshot?.state.queued ?? [],
    connected: !!endpoint && !blocked,
    disabledReason: !blocked
      ? undefined
      : active
        ? "Wait for the current turn to finish before sending with the current request settings."
        : "Resolve approvals before sending with the current request settings.",
    invalidateSession,
    status: active ? ("streaming" as const) : status,
    error,
    clearError: state.clearError,
    stop: () => {
      if (local)
        void options.stop().catch((cause: unknown) => {
          if (latest.current.threadId === threadId)
            setError(cause instanceof Error ? cause : new Error(String(cause)));
        });
      if (sessionsApi && threadId)
        void action(() => interruptChatSession(sessionsApi, threadId));
    },
    remove: (messageId: string) => void post({ messageId, delivery: "cancel" }),
    sendNow:
      !paused && snapshot?.capabilities.steer && snapshot.state.turnId
        ? (messageId: string) =>
            void post({
              delivery: "steer",
              messageId,
              expectedTurnId: snapshot.state.turnId,
            })
        : undefined,
    variant:
      queue && !blocked
        ? sessionSubmitVariant("running", {
            steer:
              !paused &&
              !!snapshot?.capabilities.steer &&
              !!snapshot.state.turnId,
            followUp: true,
            resume: false,
            interrupt: true,
          })
        : undefined,
    submit(text: string, files: FileUIPart[]) {
      if (blocked) return Promise.resolve(false);
      if (queue)
        return post({
          delivery: paused ? "queue" : undefined,
          expectedTurnId: paused ? undefined : snapshot?.state.turnId,
          messageId: generateId(),
          text,
          files,
          context: body?.context,
          contextItems: body?.contextItems,
        }).then((accepted) => {
          if (accepted && latest.current.threadId === threadId)
            options.onAccepted?.();
          return accepted;
        });
      void options.sendMessage({ text, files });
      options.onAccepted?.();
    },
  };
}
