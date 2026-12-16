import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type ChatTransport, type UIMessage } from "ai";
import { useLatest } from "../../hooks/use-latest";
import { cn } from "../../lib/utils";
import { Conversation } from "./Conversation";
import { PromptInput } from "./PromptInput";
import { QueuedMessages } from "./QueuedMessages";
import { useFollowUps } from "./use-follow-ups";
import { Suggestions } from "./Suggestion";
import { DEFAULT_REASONING_EFFORTS } from "./effort-icons";
import { defaultChatModelId } from "./models";
import {
  getChatSession,
  postToolApproval,
  type CaptainChatSession,
} from "./approval";
import { isForkSeedMessage } from "./fork-seed";
import {
  hasStructuredRuntime,
  resolveChatRuntime,
  selectedChatModel,
} from "./Chat.runtime";
import {
  createAttachmentUploadAdapter,
  type AttachmentLimits,
  type AttachmentUploadAdapter,
} from "./attachment-upload";
import { toToolRenderRegistry } from "./tool-render/registry";
import { ToolRenderRegistryProvider } from "./tool-render/context";
import { ChatRuntimeToolbar } from "./ChatRuntimeToolbar";
import type { AdvancedTab } from "../ai/ToolPreferences";
import type { SpecRuntimeFamily } from "../runtime/runtime-mode";
import type {
  ToolRenderAdapter,
  ToolRenderRegistry,
} from "./tool-render/adapter";
import type {
  ChatBudgetConfig,
  ChatModel,
  ChatMessageMetadata,
  ChatModelRuntime,
  ChatUsageSummary,
  ClaudePermissionMode,
  Suggestion,
  ToolMeta,
  ToolResultRenderer,
} from "./types";
import {
  usageSnapshotFromMetadata,
  usageSnapshotFromSession,
} from "./usage-snapshot";

/** Assistant messages carry token usage + cost the backend rode on the finish
 *  part's `messageMetadata`. */
type ChatUIMessage = UIMessage<ChatMessageMetadata>;

// Composer seeds are keyed by a monotonic id so re-seeding the same text works.
// Minted here rather than reusing a caller's `initialPrompt.id` so a host's id
// space can never collide with one a suggestion pick produced.
let _draftId = 0;
const nextDraftId = () => ++_draftId;

export type ChatProps = {
  /** Endpoint that speaks the AI SDK v6 UI Message Stream protocol.
   *  Ignored when `transport` is supplied. Defaults to "/api/chat". */
  api?: string;
  /** Model menu. When omitted and `modelsApi` is set, it is fetched. */
  models?: ChatModel[];
  /** Endpoint returning the model menu (ModelInfo[]). Defaults to
   *  "/api/chat/models". Set to null to disable fetching. */
  modelsApi?: string | null;
  /** Initially selected model id; otherwise the first configured model. */
  defaultModel?: string;
  /** Controlled selected model id. */
  model?: string;
  /** Initially selected structured runtime. */
  defaultRuntime?: ChatModelRuntime;
  /** Controlled structured runtime. */
  runtime?: ChatModelRuntime;
  /** Runtime families and their host availability. */
  runtimeFamilies?: SpecRuntimeFamily[];
  /** Reasoning-effort options for capable models. */
  reasoningEfforts?: string[];
  /** Initially selected reasoning effort ("" = none). */
  defaultReasoningEffort?: string;
  /** Controlled selected reasoning effort ("" = none). */
  reasoningEffort?: string;
  /** Sampling temperature forwarded to the backend when set. */
  temperature?: number;
  /** Per-request budget forwarded to the backend when set. */
  budget?: ChatBudgetConfig;
  /** Claude Agent SDK permission mode forwarded to the backend when set. */
  permissionMode?: ClaudePermissionMode;
  /** Notified when the user changes the model. */
  onModelChange?: (id: string) => void;
  /** Notified when the user changes any runtime field. */
  onRuntimeChange?: (runtime: ChatModelRuntime) => void;
  /** Notified when the user changes reasoning effort. */
  onReasoningEffortChange?: (effort: string) => void;
  /** Notified when the user changes Claude permission mode. */
  onPermissionModeChange?: (mode: ClaudePermissionMode) => void;
  /** Notified when the user edits the cost or max-token cap in the runtime bar. */
  onBudgetChange?: (budget: ChatBudgetConfig) => void;
  /** Opens the host's tool preferences on a tab; adds the matching entries to the runtime bar's ⋮ menu. */
  onOpenToolPreferences?: (tab: AdvancedTab) => void;
  /** Notified after each assistant turn with a usage snapshot (tokens used out
   *  of the model's context window + cumulative cost), for a usage gauge. */
  onUsage?: (usage: ChatUsageSummary) => void;
  /** Suggested prompts offered while the conversation is still empty. */
  suggestions?: Suggestion[];
  /** Prompts proposed for this particular open — e.g. the opener a host's "Ask
   *  AI" button rendered for the thing being asked about. Shown in place of
   *  `suggestions`, and unlike them they stay offered once the conversation has
   *  started, because a host may propose them into a chat that is already
   *  running. Cleared through `onProposedPromptsConsumed`. */
  proposedPrompts?: Suggestion[] | null;
  /** Called once the proposed prompts have been acted on — one was picked, or
   *  the user sent a message of their own. */
  onProposedPromptsConsumed?: () => void;
  /** Enables file/image attachments. */
  enableAttachments?: boolean;
  /** Upload endpoint used before an attachment is added to a chat message. */
  attachmentsApi?: string;
  /** Custom durable upload adapter; overrides attachmentsApi. */
  attachmentUpload?: AttachmentUploadAdapter;
  attachmentLimits?: AttachmentLimits;
  /** Captain thread id used as the AI SDK chat id and forwarded in the body. */
  threadId?: string;
  /** Canonical Captain session endpoint used to hydrate messages and resolve
   *  approvals. The session and approval ids are appended to this URL. */
  sessionsApi?: string | null;
  /** Prevents changing model/backend for an existing Captain session. Effort
   *  and other per-turn generation settings remain editable. */
  runtimeLocked?: boolean;
  /** Reports the number of real (non-fork-seed) persisted/UI messages. */
  onMessageCountChange?: (count: number) => void;
  /** Reports the authoritative Captain session after detail hydration. */
  onSessionHydrated?: (session: CaptainChatSession) => void;
  /** Optional host renderer for recognized completed tool outputs. Takes
   *  priority over `toolRenderers` on the output surface. */
  renderToolResult?: ToolResultRenderer;
  /** Tool catalog, used to resolve each call's input/output JSON Schema so
   *  params and results render with real labels instead of raw JSON. */
  tools?: ToolMeta[];
  /** Domain tool renderers. Host adapters are matched before the built-in
   *  heuristics, which stay as the floor. */
  toolRenderers?: ToolRenderAdapter[] | ToolRenderRegistry;
  /** Extra fields merged into every request body. */
  body?: Record<string, unknown>;
  /** Pre-built transport (e.g. a mock for stories/tests). */
  transport?: ChatTransport<UIMessage>;
  /** Initial messages to seed the conversation. */
  initialMessages?: UIMessage[];
  /** Prompt to prefill the composer with once. It is never submitted on the
   *  user's behalf — they read it, edit it if they want, and press send. A new
   *  `id` re-seeds even when the text repeats. */
  initialPrompt?: { id: number; text: string } | null;
  /** Called after `initialPrompt` has been placed in the composer. */
  onInitialPromptConsumed?: () => void;
  placeholder?: string;
  emptyState?: React.ReactNode;
  className?: string;
};

/** Self-contained AI chat over a v6-compatible `/api/chat`: a streaming
 *  conversation with model/effort selectors, suggestions, attachments,
 *  per-message copy/regenerate, and human-in-the-loop tool approvals. The
 *  backend owns model selection and tool execution; the selected model,
 *  effort, permission mode and thread id are forwarded in the request body. */
export function Chat({
  api = "/api/chat",
  models: modelsProp,
  modelsApi = "/api/chat/models",
  defaultModel,
  model: controlledModel,
  defaultRuntime,
  runtime: controlledRuntime,
  runtimeFamilies,
  reasoningEfforts = DEFAULT_REASONING_EFFORTS,
  defaultReasoningEffort,
  reasoningEffort: controlledEffort,
  temperature,
  budget,
  permissionMode,
  onModelChange,
  onRuntimeChange,
  onReasoningEffortChange,
  onPermissionModeChange,
  onBudgetChange,
  onOpenToolPreferences,
  onUsage,
  suggestions,
  proposedPrompts,
  onProposedPromptsConsumed,
  enableAttachments = false,
  attachmentsApi = "/api/attachments",
  attachmentUpload,
  attachmentLimits,
  threadId,
  sessionsApi = null,
  runtimeLocked = false,
  onMessageCountChange,
  onSessionHydrated,
  renderToolResult,
  tools,
  toolRenderers,
  body,
  transport,
  initialMessages,
  initialPrompt,
  onInitialPromptConsumed,
  placeholder,
  emptyState,
  className,
}: ChatProps) {
  const [models, setModels] = useState<ChatModel[]>(modelsProp ?? []);
  const [internalRuntime, setInternalRuntime] = useState<ChatModelRuntime>(
    () =>
      controlledRuntime ??
      resolveChatRuntime({
        models: modelsProp ?? [],
        current: defaultRuntime,
        preferredModel:
          controlledModel ??
          (defaultRuntime
            ? undefined
            : (defaultModel ?? defaultChatModelId(modelsProp ?? []))),
        effort: controlledEffort ?? defaultReasoningEffort,
        temperature,
        reasoningEfforts,
      }),
  );
  const [usage, setUsage] = useState<ChatUsageSummary | null>(null);
  const [approvalError, setApprovalError] = useState<Error | undefined>();
  const [approvalsInFlight, setApprovalsInFlight] = useState(
    () => new Map<string | undefined, number>(),
  );
  const lastDefaultModel = useRef(defaultModel);
  const [draft, setDraft] = useState<{ id: number; text: string } | null>(null);
  const seededInitialPromptId = useRef<number | null>(null);
  const [hadProposals, setHadProposals] = useState(false);
  if (proposedPrompts?.length && !hadProposals) setHadProposals(true);
  const activeThreadRef = useLatest(threadId);
  const onMessageCountChangeRef = useLatest(onMessageCountChange);
  const onSessionHydratedRef = useLatest(onSessionHydrated);
  const runtime = controlledRuntime ?? internalRuntime;

  // Provided once here; <ToolCall> reads it from context, so no tool-render
  // props thread through Conversation/Message.
  const toolRegistry = useMemo(
    () => toToolRenderRegistry(toolRenderers, tools ? { tools } : {}),
    [toolRenderers, tools],
  );

  useEffect(() => {
    if (!modelsProp) return;
    setModels(modelsProp);
  }, [modelsProp]);

  // Fetch the model menu unless one was supplied or fetching is disabled.
  useEffect(() => {
    if (modelsProp || !modelsApi) return;
    let cancelled = false;
    fetch(modelsApi)
      .then((r) =>
        r.ok ? r.json() : Promise.reject(new Error(`models ${r.status}`)),
      )
      .then((data: ChatModel[]) => {
        if (cancelled) return;
        setModels(data);
      })
      .catch((err) =>
        console.warn("clicky-ui: failed to load chat models", err),
      );
    return () => {
      cancelled = true;
    };
  }, [modelsProp, modelsApi]);

  useEffect(() => {
    if (controlledRuntime !== undefined) return;
    const defaultChanged =
      Boolean(defaultModel) && defaultModel !== lastDefaultModel.current;
    lastDefaultModel.current = defaultModel;
    setInternalRuntime((current) =>
      resolveChatRuntime({
        models,
        current,
        preferredModel:
          controlledModel ??
          (defaultChanged
            ? defaultModel
            : (selectedChatModel(models, current)?.id ??
              defaultModel ??
              defaultChatModelId(models))),
        effort: controlledEffort,
        temperature,
        reasoningEfforts,
      }),
    );
  }, [
    controlledEffort,
    controlledModel,
    controlledRuntime,
    defaultModel,
    models,
    reasoningEfforts,
    temperature,
  ]);

  const selectedModel = selectedChatModel(models, runtime);
  const structuredRuntime = hasStructuredRuntime(runtime, selectedModel);
  const resolvedAttachmentUpload = useMemo(
    () =>
      attachmentUpload ??
      createAttachmentUploadAdapter({ endpoint: attachmentsApi }),
    [attachmentUpload, attachmentsApi],
  );

  // A function body keeps the transport stable while always sending the latest
  // model/effort/runtime selections.
  const bodyRef = useLatest<Record<string, unknown>>({
    ...body,
    ...(structuredRuntime
      ? { runtime }
      : {
          ...(runtime.model ? { model: runtime.model } : {}),
          ...(runtime.effort ? { reasoningEffort: runtime.effort } : {}),
          ...(runtime.temperature !== undefined
            ? { temperature: runtime.temperature }
            : {}),
        }),
    ...(budget && (budget.cost !== undefined || budget.maxTokens !== undefined)
      ? { budget }
      : {}),
    ...(permissionMode ? { permissionMode } : {}),
    ...(threadId ? { threadId } : {}),
  });

  const resolvedTransport = useMemo<ChatTransport<UIMessage>>(
    () =>
      transport ??
      new DefaultChatTransport({ api, body: () => bodyRef.current }),
    [transport, api],
  );

  const {
    messages,
    setMessages,
    sendMessage,
    regenerate,
    status,
    error,
    clearError,
    stop,
  } = useChat<ChatUIMessage>({
    transport: resolvedTransport,
    ...(threadId ? { id: threadId } : {}),
    ...(initialMessages
      ? { messages: initialMessages as ChatUIMessage[] }
      : {}),
  });
  const setMessagesRef = useLatest(setMessages);
  const last = messages.at(-1);
  const [queueThread, setQueueThread] = useState<string>();
  const followUps = useFollowUps({
    threadId,
    sessionsApi: queueThread === threadId ? sessionsApi : null,
    status,
    sendMessage,
    stop,
    body,
    onSession: (session) => applySession(session),
    paused:
      (approvalsInFlight.get(threadId) ?? 0) > 0 ||
      !!last?.parts.some(
        (part) => "state" in part && part.state === "approval-requested",
      ),
  });
  const retry =
    !approvalError &&
    !followUps.error &&
    status === "error" &&
    last?.role === "user" &&
    /^message \d+ part \d+: tool call ".+" is not terminal \(state "input-available"\)$/.test(
      error?.message.trim() ?? "",
    )
      ? () => {
          setMessages(messages.slice(0, -1));
          void sendMessage(last, { body: { sendNow: true } });
        }
      : undefined;
  const hydratedUsageRef = useRef<ChatUsageSummary | null>(null);
  const hydratedAssistantRef = useRef<ChatUIMessage | undefined>(undefined);

  const applySession = useCallback((session: CaptainChatSession) => {
    const snapshot = usageSnapshotFromSession(session);
    hydratedUsageRef.current = snapshot;
    hydratedAssistantRef.current = [...session.messages].reverse().find((message) => message.role === "assistant") as ChatUIMessage | undefined;
    setUsage(snapshot);
    setMessagesRef.current(session.messages as ChatUIMessage[]);
  }, []);

  useEffect(() => {
    if (!sessionsApi || !threadId) return;
    let cancelled = false;
    setQueueThread(undefined);
    setApprovalError(undefined);
    hydratedUsageRef.current = null;
    hydratedAssistantRef.current = undefined;
    setUsage(null);
    setMessagesRef.current([]);
    void getChatSession(sessionsApi, threadId)
      .then((session) => {
        if (cancelled) return;
        if (session.id !== threadId) {
          throw new Error(
            `Captain chat session response ID "${session.id}" does not match requested session "${threadId}".`,
          );
        }
        if (session.queueSupported) setQueueThread(session.id);
        applySession(session);
        onSessionHydratedRef.current?.(session);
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
  }, [applySession, sessionsApi, threadId]);

  useEffect(() => {
    onMessageCountChangeRef.current?.(
      messages.filter((message) => !isForkSeedMessage(message)).length,
    );
  }, [messages]);

  // An initial prompt is a draft, not a turn: it lands in the composer and
  // waits for the user to send it. Unlike a send it needs no live transport and
  // no hydrated session, so it seeds immediately.
  useEffect(() => {
    if (!initialPrompt) return;
    if (seededInitialPromptId.current === initialPrompt.id) return;
    const text = initialPrompt.text.trim();
    if (!text) return;
    seededInitialPromptId.current = initialPrompt.id;
    setDraft({ id: nextDraftId(), text });
    onInitialPromptConsumed?.();
  }, [initialPrompt, onInitialPromptConsumed]);

  // Surface a usage snapshot after each settled assistant turn. The backend
  // rides usage/cost on the finish part's messageMetadata; we read it off the
  // last assistant message, preserving provider context independently of billing.
  const onUsageRef = useLatest(onUsage);
  useEffect(() => {
    if (status !== "ready") return;
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    if (hydratedUsageRef.current && last?.id === hydratedAssistantRef.current?.id && last?.metadata === hydratedAssistantRef.current?.metadata) {
      setUsage(hydratedUsageRef.current);
      onUsageRef.current?.(hydratedUsageRef.current);
      return;
    }
    const meta = last?.metadata;
    if (!meta) {
      setUsage(null);
      return;
    }
    const settledModel = meta.model
      ? selectedChatModel(models, { id: meta.model, model: meta.model })
      : undefined;
    const snapshot = usageSnapshotFromMetadata(meta, {
      modelLabel: settledModel?.label,
      messageCount: messages.length,
    });
    setUsage(snapshot);
    onUsageRef.current?.(snapshot);
  }, [messages, models, status]);

  const handleRuntimeChange = (next: ChatModelRuntime) => {
    if (controlledRuntime === undefined) setInternalRuntime(next);
    onRuntimeChange?.(next);
    const nextModel = selectedChatModel(models, next);
    const currentModelId = selectedModel?.id ?? runtime.id ?? runtime.model ?? "";
    const nextModelId = nextModel?.id ?? next.id ?? next.model ?? "";
    if (nextModelId !== currentModelId) {
      onModelChange?.(nextModelId);
    }
    if ((next.effort ?? "") !== (runtime.effort ?? "")) {
      onReasoningEffortChange?.(next.effort ?? "");
    }
  };

  const resolveToolApproval = async (
    id: string,
    approved: boolean,
    reason?: string,
  ) => {
    const approvalThreadId = threadId;
    setApprovalError(undefined);
    setApprovalsInFlight((counts) =>
      new Map(counts).set(approvalThreadId, (counts.get(approvalThreadId) ?? 0) + 1),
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
      });
      if (activeThreadRef.current !== approvalThreadId) return;
      if (session.id !== approvalThreadId) {
        throw new Error(
          `Captain chat session response ID "${session.id}" does not match active session "${approvalThreadId ?? ""}".`,
        );
      }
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

  const toolbar = (
    <ChatRuntimeToolbar
      models={models}
      runtime={runtime}
      runtimeFamilies={runtimeFamilies}
      reasoningEfforts={reasoningEfforts}
      selectedModel={selectedModel}
      usage={usage}
      threadId={threadId}
      locked={runtimeLocked}
      onRuntimeChange={handleRuntimeChange}
      permissionMode={permissionMode}
      onPermissionModeChange={onPermissionModeChange}
      budget={budget}
      onBudgetChange={onBudgetChange}
      onOpenToolPreferences={onOpenToolPreferences}
    />
  );

  const empty =
    messages.length === 0 && emptyState ? (
      <div className="flex flex-col items-center gap-4">{emptyState}</div>
    ) : undefined;

  // Prompts proposed for this open outrank the static suggestions and survive a
  // running conversation — a host can propose into a chat that already has one.
  // The static list is an empty-state affordance and retires once a turn exists;
  // it also never comes back after proposals were consumed, because falling back
  // to the application's generic prompts under a chat opened about one cell
  // reads as an unrelated non-sequitur.
  const chips = proposedPrompts?.length
    ? proposedPrompts
    : messages.length === 0 && !hadProposals
      ? suggestions
      : undefined;

  const pickSuggestion = (text: string) => {
    setDraft({ id: nextDraftId(), text });
    onProposedPromptsConsumed?.();
  };

  return (
    <ToolRenderRegistryProvider value={toolRegistry}>
      <div className={cn("flex h-full flex-col", className)}>
        <Conversation
          messages={messages}
          status={status}
          error={approvalError ?? followUps.error ?? error}
          onSendNow={retry}
          onClearError={() => {
            followUps.clearError();
            setApprovalError(undefined);
            clearError();
          }}
          {...(threadId ? { sessionId: threadId } : {})}
          {...(selectedModel?.id
            ? { model: selectedModel.id }
            : runtime.model
              ? { model: runtime.model }
              : {})}
          suppressWaiting={(approvalsInFlight.get(threadId) ?? 0) > 0}
          emptyState={empty}
          onRegenerate={(messageId) => void regenerate({ messageId })}
          onApprove={resolveToolApproval}
          {...(renderToolResult ? { renderToolResult } : {})}
        />
        <div className="flex shrink-0 flex-col gap-2 p-4 pt-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {chips && chips.length > 0 && (
            <Suggestions suggestions={chips} onSelect={pickSuggestion} />
          )}
          <QueuedMessages messages={followUps.messages} onRemove={followUps.remove} onSendNow={followUps.sendNow} />
          <PromptInput
            allowSubmitWhileStreaming={followUps.connected}
            submitVariant={followUps.variant}
            status={followUps.status}
            onStop={followUps.stop}
            placeholder={placeholder}
            enableAttachments={enableAttachments}
            attachmentUpload={resolvedAttachmentUpload}
            {...(selectedModel?.inputMediaTypes
              ? { acceptedMediaTypes: selectedModel.inputMediaTypes }
              : {})}
            {...(attachmentLimits ? { attachmentLimits } : {})}
            draft={draft}
            toolbar={toolbar}
            onSubmit={(text, files) => {
              onProposedPromptsConsumed?.();
              return followUps.submit(text, files);
            }}
          />
        </div>
      </div>
    </ToolRenderRegistryProvider>
  );
}
