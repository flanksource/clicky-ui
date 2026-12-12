import { ContextMeter } from "./ContextMeter";
import { providerIcon, providerIconColor } from "./provider-icons";
import type {
  ChatBudgetConfig,
  ChatModel,
  ChatModelRuntime,
  ChatUsageSummary,
  ClaudePermissionMode,
} from "./types";
import {
  chatRuntimeActionFields,
  chatRuntimeBarValue,
  splitChatRuntimeBarChange,
} from "./chat-runtime-fields";
import { UiCoins, UiShield } from "../../icons";
import type { AdvancedTab } from "../ai/ToolPreferences";
import { RuntimeBar, type RuntimeBarValue } from "../runtime/RuntimeBar";
import type { SpecRuntimeFamily } from "../runtime/runtime-mode";

export type ChatRuntimeToolbarProps = {
  models: ChatModel[];
  runtime: ChatModelRuntime;
  runtimeFamilies?: SpecRuntimeFamily[] | undefined;
  reasoningEfforts: string[];
  selectedModel?: ChatModel | undefined;
  usage?: ChatUsageSummary | null | undefined;
  threadId?: string | undefined;
  /** Locks mode and model; effort, permissions and limits stay editable. */
  locked?: boolean | undefined;
  onRuntimeChange: (runtime: ChatModelRuntime) => void;
  /** Claude permission mode. The permission control needs `onPermissionModeChange` too. */
  permissionMode?: ClaudePermissionMode | undefined;
  onPermissionModeChange?: ((mode: ClaudePermissionMode) => void) | undefined;
  /** Cost and max-token caps. The limit controls need `onBudgetChange` too. */
  budget?: ChatBudgetConfig | undefined;
  onBudgetChange?: ((budget: ChatBudgetConfig) => void) | undefined;
  /** Adds "Tools & approvals…" and "Costs…" entries to the ⋮ menu. */
  onOpenToolPreferences?: ((tab: AdvancedTab) => void) | undefined;
};

export function ChatRuntimeToolbar({
  models,
  runtime,
  runtimeFamilies,
  reasoningEfforts,
  selectedModel,
  usage,
  threadId,
  locked = false,
  onRuntimeChange,
  permissionMode = "default",
  onPermissionModeChange,
  budget,
  onBudgetChange,
  onOpenToolPreferences,
}: ChatRuntimeToolbarProps) {
  const handleBarChange = (value: RuntimeBarValue) => {
    const changes = splitChatRuntimeBarChange({ value, runtime, budget });
    if (changes.runtime) onRuntimeChange(changes.runtime);
    if (changes.budget) onBudgetChange?.(changes.budget);
  };
  const showRuntimeBar = Boolean(
    runtimeFamilies?.length ||
    models.length ||
    runtime.mode ||
    runtime.id ||
    runtime.model,
  );
  const showContextMeter = Boolean(threadId || selectedModel || usage);
  if (!showRuntimeBar && !showContextMeter) return null;

  const ModelGlyph = providerIcon(usage?.provider);

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      {showRuntimeBar && (
        <div className="min-w-0 flex-auto">
          <RuntimeBar
            value={chatRuntimeBarValue(runtime, budget)}
            onChange={handleBarChange}
            models={models}
            reasoningEfforts={reasoningEfforts}
            locked={locked}
            showCost={Boolean(onBudgetChange)}
            actions={{
              fields: chatRuntimeActionFields({
                permissionMode,
                onPermissionModeChange,
                budget,
                onBudgetChange,
              }),
              ...(onOpenToolPreferences
                ? {
                    menu: [
                      {
                        label: "Tools & approvals…",
                        icon: UiShield,
                        onSelect: () => onOpenToolPreferences("permissions"),
                      },
                      {
                        label: "Costs…",
                        icon: UiCoins,
                        onSelect: () => onOpenToolPreferences("costs"),
                      },
                    ],
                  }
                : {}),
            }}
            {...(runtimeFamilies ? { families: runtimeFamilies } : {})}
          />
        </div>
      )}
      {showContextMeter && (
        <>
          {!showRuntimeBar && <div className="flex-1" />}
          <div className="ml-auto flex shrink-0 items-center">
            <ContextMeter
              mode="gauge"
              usedPercent={
                usage?.freePercent !== undefined
                  ? 100 - usage.freePercent
                  : undefined
              }
              usedTokens={usage?.usedTokens}
              windowTokens={usage?.maxTokens}
              {...(usage?.messageCount != null
                ? { messageCount: usage.messageCount }
                : {})}
              {...(usage?.cost != null ? { cost: { total: usage.cost } } : {})}
              {...(usage?.provider ? { provider: usage.provider } : {})}
              {...(usage?.executionMode
                ? { executionMode: usage.executionMode }
                : {})}
              {...(usage?.model
                ? { model: usage.model }
                : usage?.modelLabel
                  ? { model: usage.modelLabel }
                  : {})}
              {...(usage?.captainSessionId
                ? { captainSessionId: usage.captainSessionId }
                : {})}
              {...(usage?.providerSessionId
                ? { providerSessionId: usage.providerSessionId }
                : {})}
              {...(usage?.threadId ? { threadId: usage.threadId } : {})}
              {...(usage?.turnId ? { turnId: usage.turnId } : {})}
              {...(runtime.effort ? { effort: runtime.effort } : {})}
              {...(ModelGlyph ? { modelIcon: ModelGlyph } : {})}
              {...(usage?.provider
                ? {
                    modelIconClassName: providerIconColor(usage.provider),
                  }
                : {})}
            />
          </div>
        </>
      )}
    </div>
  );
}
