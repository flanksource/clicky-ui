import { useEffect, useState } from "react";
import type { ChatProps } from "./Chat";
import {
  hasStructuredRuntime,
  resolveChatRuntime,
  selectedChatModel,
} from "./Chat.runtime";
import { DEFAULT_REASONING_EFFORTS } from "./effort-icons";
import { defaultChatModelId } from "./models";
import type { ChatModel, ChatModelRuntime } from "./types";

function useChatModels({
  models: modelsProp,
  modelsApi = "/api/chat/models",
}: ChatProps) {
  const [models, setModels] = useState<ChatModel[]>([]);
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

  return modelsProp ?? models;
}

function requestBody(
  { body, budget, permissionMode, threadId }: ChatProps,
  runtime: ChatModelRuntime,
  selectedModel: ChatModel | undefined,
) {
  const structuredRuntime = hasStructuredRuntime(runtime, selectedModel);
  return {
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
  };
}

export function useChatRuntime(props: ChatProps) {
  const {
    runtime: controlledRuntime,
    defaultModel,
    defaultRuntime,
    reasoningEfforts = DEFAULT_REASONING_EFFORTS,
    onRuntimeChange,
    onModelChange,
    onReasoningEffortChange,
  } = props;
  const models = useChatModels(props);
  const [selection, setSelection] = useState<{
    defaultModel: string | undefined;
    runtime: ChatModelRuntime;
  }>();
  if (selection && selection.defaultModel !== defaultModel)
    setSelection(undefined);
  const selected = selection?.runtime;
  const current = selected ?? defaultRuntime;
  const runtime =
    controlledRuntime ??
    resolveChatRuntime({
      models,
      current,
      preferredModel:
        props.model ??
        (selected || current?.id || current?.model
          ? undefined
          : (defaultModel ?? defaultChatModelId(models))),
      effort:
        props.reasoningEffort ??
        (selected ? undefined : props.defaultReasoningEffort),
      temperature: props.temperature,
      reasoningEfforts,
    });
  const selectedModel = selectedChatModel(models, runtime);
  const handleRuntimeChange = (next: ChatModelRuntime) => {
    if (controlledRuntime === undefined)
      setSelection({ defaultModel, runtime: next });
    onRuntimeChange?.(next);
    const nextModel = selectedChatModel(models, next);
    const currentModelId =
      selectedModel?.id ?? runtime.id ?? runtime.model ?? "";
    const nextModelId = nextModel?.id ?? next.id ?? next.model ?? "";
    if (nextModelId !== currentModelId) {
      onModelChange?.(nextModelId);
    }
    if ((next.effort ?? "") !== (runtime.effort ?? "")) {
      onReasoningEffortChange?.(next.effort ?? "");
    }
  };

  return {
    models,
    runtime,
    selectedModel,
    reasoningEfforts,
    handleRuntimeChange,
    body: requestBody(props, runtime, selectedModel),
  };
}
