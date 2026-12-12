import { Button } from "../../components/button";
import { RuntimeBar, type RuntimeBarValue } from "../runtime/RuntimeBar";
import type { SpecRuntimeFamily } from "../runtime/runtime-mode";
import {
  chatRuntimeActionFields,
  chatRuntimeBarValue,
  splitChatRuntimeBarChange,
} from "../chat/chat-runtime-fields";
import type {
  ChatBudgetConfig,
  ChatModel,
  ChatModelRuntime,
  ClaudePermissionMode,
} from "../chat/types";

export type AdvancedChatConfigProps = {
  models: ChatModel[];
  runtime: ChatModelRuntime;
  onRuntimeChange?: ((runtime: ChatModelRuntime) => void) | undefined;
  runtimeFamilies?: SpecRuntimeFamily[] | undefined;
  reasoningEfforts: string[];
  runtimeLocked?: boolean | undefined;
  permissionMode: ClaudePermissionMode;
  onPermissionModeChange?: ((mode: ClaudePermissionMode) => void) | undefined;
  budget?: ChatBudgetConfig | undefined;
  onBudgetChange?: ((budget: ChatBudgetConfig) => void) | undefined;
  catalogLoading?: boolean | undefined;
  catalogError?: string | null | undefined;
  onCatalogRetry?: (() => void) | undefined;
};

export function AdvancedChatConfig({
  models,
  runtime,
  onRuntimeChange,
  runtimeFamilies,
  reasoningEfforts,
  runtimeLocked = false,
  permissionMode,
  onPermissionModeChange,
  budget,
  onBudgetChange,
  catalogLoading = false,
  catalogError = null,
  onCatalogRetry,
}: AdvancedChatConfigProps) {
  const handleBarChange = (value: RuntimeBarValue) => {
    const changes = splitChatRuntimeBarChange({ value, runtime, budget });
    if (changes.runtime) onRuntimeChange?.(changes.runtime);
    if (changes.budget) onBudgetChange?.(changes.budget);
  };

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
      <section className="space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Runtime
        </div>
        {runtimeLocked && (
          <div className="rounded border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            Model and backend are locked after the first message. Fork this
            conversation to change them; effort, permissions and cost remain
            adjustable.
          </div>
        )}
        {catalogLoading && (
          <div className="text-xs text-muted-foreground">
            Checking model and runtime availability…
          </div>
        )}
        {catalogError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
          >
            <span>{catalogError}</span>
            {onCatalogRetry && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onCatalogRetry}
              >
                Retry
              </Button>
            )}
          </div>
        )}
        <RuntimeBar
          ariaLabel="Advanced runtime"
          value={chatRuntimeBarValue(runtime, budget)}
          onChange={handleBarChange}
          models={models}
          reasoningEfforts={reasoningEfforts}
          locked={runtimeLocked}
          showCost
          actions={{
            fields: chatRuntimeActionFields({
              permissionMode,
              onPermissionModeChange,
              budget,
              onBudgetChange,
            }),
          }}
          {...(runtimeFamilies ? { families: runtimeFamilies } : {})}
          className="max-w-full"
        />
      </section>
    </div>
  );
}

