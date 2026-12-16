import { useEffect, useRef, useState } from "react";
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
  sendMessage: (message: {
    text: string;
    files: FileUIPart[];
  }) => Promise<void>;
  stop: () => Promise<void>;
  onSession: (session: CaptainChatSession) => void;
};

export function useFollowUps(options: Options) {
  const { threadId, sessionsApi, status, paused, body } = options;
  const endpoint =
    sessionsApi && threadId
      ? sessionEndpoint(sessionsApi, threadId)
      : undefined;
  const query = sessionsApi?.replace(/\/+$/, "").endsWith("/api/v1/sessions")
    ? "?view=chat"
    : "";
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState<Error>();
  const [refresh, setRefresh] = useState(0);
  const latest = useLatest(options);
  const lastState = useRef<State | undefined>(undefined);
  const local = status === "streaming" || status === "submitted";
  const active =
    local ||
    snapshot?.state.status === "running" ||
    snapshot?.state.status === "starting";
  const queue = !!endpoint && (active || paused);

  useEffect(() => {
    setSnapshot(undefined);
    setError(undefined);
    lastState.current = undefined;
  }, [endpoint]);

  useEffect(() => {
    if (!endpoint || !sessionsApi || !threadId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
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
        if (cancelled) return;
        const previous = lastState.current;
        if (data.state.error && data.state.error !== previous?.error)
          setError(new Error(data.state.error));
        setSnapshot(data);
        if (data.state.status !== "idle" || local) delay = 750;
        if (
          !local &&
          status === "ready" &&
          previous &&
          (previous.revision !== data.state.revision ||
            (previous.status !== "idle" && data.state.status === "idle") ||
            previous.queued.length > data.state.queued.length)
        ) {
          const session = await getChatSession(sessionsApi, threadId);
          if (session.id !== threadId)
            throw new Error(
              "Session changed while refreshing the conversation",
            );
          if (cancelled) return;
          latest.current.onSession(session);
        }
        if (!local) lastState.current = data.state;
        else if (!previous) lastState.current = data.state;
      } catch (cause) {
        if (!cancelled)
          setError(cause instanceof Error ? cause : new Error(String(cause)));
      } finally {
        if (!cancelled) timer = setTimeout(poll, delay);
      }
    };
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [endpoint, threadId, sessionsApi, query, local, status, paused, refresh]);

  async function action(run: () => Promise<void>) {
    try {
      await run();
      if (latest.current.threadId === threadId) {
        setError(undefined);
        setRefresh((n) => n + 1);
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
    connected: !!endpoint,
    status: active ? ("streaming" as const) : status,
    error,
    clearError: () => setError(undefined),
    stop: () =>
      void action(() =>
        sessionsApi && threadId
          ? interruptChatSession(sessionsApi, threadId)
          : options.stop(),
      ),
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
    variant: queue
      ? sessionSubmitVariant("running", {
          steer: !paused && !!snapshot?.capabilities.steer && !!snapshot.state.turnId,
          followUp: true,
          resume: false,
          interrupt: true,
        })
      : undefined,
    submit(text: string, files: FileUIPart[]) {
      if (queue)
        return post({
          delivery: paused ? "queue" : undefined,
          expectedTurnId: paused ? undefined : snapshot?.state.turnId,
          messageId: generateId(),
          text,
          files,
          context: body?.context,
          contextItems: body?.contextItems,
        });
      void options.sendMessage({ text, files });
    },
  };
}
