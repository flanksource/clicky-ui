import { UiChip } from "../../icons";
import { cn } from "../../lib/utils";
import { sessionTone } from "../ai/session-tones";
import { permissionModeVisual } from "../ai/SpecRuntimeEditor/permission-mode-visuals";
import { Icon } from "../Icon";
import type { RuntimeBarValue } from "../runtime/RuntimeBar";
import { limitField } from "../runtime/RuntimeBar.fields";
import type { RuntimeBarAction } from "../runtime/RuntimeBarActions";
import {
  SEGMENT_CAPTION_CLASS,
  SEGMENT_KEY_CLASS,
  SegmentItemLabel,
} from "../runtime/RuntimeBarSegment";
import {
  CLAUDE_PERMISSION_MODE_OPTIONS,
  type ChatBudgetConfig,
  type ChatModelRuntime,
  type ClaudePermissionMode,
} from "./types";

const PERMISSION_GROUP = "Permission mode";

export const MAX_TOKENS_PRESETS = [1024, 4096, 8192, 16384, 32768] as const;

export function parseMaxTokens(text: string): number | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  const tokens = Number(trimmed);
  return Number.isInteger(tokens) && tokens > 0 ? tokens : undefined;
}

function formatMaxTokens(tokens: number | undefined): string | undefined {
  return tokens === undefined ? undefined : tokens.toLocaleString("en-US");
}

/** Runtime-bar control for `ChatBudgetConfig.maxTokens`, the per-call output cap. */
export function maxTokensField({
  value,
  onChange,
}: {
  value: number | undefined;
  onChange: (next: number | undefined) => void;
}): RuntimeBarAction {
  return limitField({
    id: "budget.maxTokens",
    label: "Max tokens",
    inputLabel: "Max output tokens",
    icon: UiChip,
    current: formatMaxTokens(value),
    text: value === undefined ? "" : String(value),
    placeholder: "8192",
    presets: MAX_TOKENS_PRESETS.map((tokens) => ({
      label: formatMaxTokens(tokens)!,
      value: tokens,
    })),
    parse: parseMaxTokens,
    onChange,
  });
}

/** Sets or clears one limit of the chat budget, returning a new budget. */
export function withChatBudgetLimit(
  budget: ChatBudgetConfig | undefined,
  key: keyof ChatBudgetConfig,
  next: number | undefined,
): ChatBudgetConfig {
  const updated: ChatBudgetConfig = { ...budget };
  if (next === undefined) delete updated[key];
  else updated[key] = next;
  return updated;
}

/** The chat keeps the runtime and the budget in separate settings, but the
 *  runtime bar edits the run's cost cap alongside its identity. Merge them for
 *  the bar on the way in... */
export function chatRuntimeBarValue(
  runtime: ChatModelRuntime,
  budget: ChatBudgetConfig | undefined,
): RuntimeBarValue {
  return {
    ...runtime,
    ...(budget?.cost !== undefined ? { budget: { cost: budget.cost } } : {}),
  };
}

/** ...and split them again on the way out. Only the parts that actually changed
 *  are returned, so a cost edit never reports a runtime change and vice versa. */
export function splitChatRuntimeBarChange({
  value: { budget: limits, ...next },
  runtime,
  budget,
}: {
  value: RuntimeBarValue;
  runtime: ChatModelRuntime;
  budget: ChatBudgetConfig | undefined;
}): { runtime?: ChatModelRuntime; budget?: ChatBudgetConfig } {
  const runtimeChanged =
    next.model !== runtime.model ||
    next.id !== runtime.id ||
    next.mode !== runtime.mode ||
    next.temperature !== runtime.temperature ||
    next.effort !== runtime.effort ||
    next.noCache !== runtime.noCache ||
    next.fallbacks !== runtime.fallbacks;
  return {
    ...(runtimeChanged ? { runtime: next } : {}),
    ...(limits?.cost === budget?.cost
      ? {}
      : { budget: withChatBudgetLimit(budget, "cost", limits?.cost) }),
  };
}

/** The chat speaks Claude's permission vocabulary, so it borrows Claude's
 *  per-mode glyphs and tones from the shared runtime-bar visuals. */
export function chatPermissionField(
  current: ClaudePermissionMode,
  onChange: (mode: ClaudePermissionMode) => void,
): RuntimeBarAction {
  const option = CLAUDE_PERMISSION_MODE_OPTIONS.find(
    (entry) => entry.value === current,
  );
  const label = option?.label ?? current;
  const visual = (mode: ClaudePermissionMode) =>
    permissionModeVisual("claude", mode);
  const currentVisual = visual(current);
  return {
    id: "permissions.mode",
    isSet: true,
    label: PERMISSION_GROUP,
    icon: currentVisual.icon,
    iconClassName: sessionTone(currentVisual.tone).text,
    title: `${PERMISSION_GROUP} — ${label}`,
    caption: (
      <>
        <span className={cn(SEGMENT_KEY_CLASS, "min-w-0 truncate")}>Perms</span>
        <Icon
          icon={currentVisual.icon}
          className={cn(
            "size-4 shrink-0",
            sessionTone(currentVisual.tone).text,
          )}
        />
        <span className={cn(SEGMENT_CAPTION_CLASS, "shrink-0")}>{label}</span>
      </>
    ),
    items: CLAUDE_PERMISSION_MODE_OPTIONS.map((entry) => ({
      group: PERMISSION_GROUP,
      icon: visual(entry.value).icon,
      iconClassName: sessionTone(visual(entry.value).tone).text,
      label: (
        <SegmentItemLabel
          text={entry.label}
          hint={entry.description}
          selected={entry.value === current}
          stacked
        />
      ),
      onSelect: () => onChange(entry.value),
    })),
  };
}

/** The settings the chat honours beyond mode, model and effort: permission mode
 *  and the output-token cap. A field is offered only when its change handler is
 *  supplied, so the bar never shows a control that does nothing. */
export function chatRuntimeActionFields({
  permissionMode,
  onPermissionModeChange,
  budget,
  onBudgetChange,
}: {
  permissionMode: ClaudePermissionMode;
  onPermissionModeChange: ((mode: ClaudePermissionMode) => void) | undefined;
  budget: ChatBudgetConfig | undefined;
  onBudgetChange: ((budget: ChatBudgetConfig) => void) | undefined;
}): RuntimeBarAction[] {
  return [
    ...(onPermissionModeChange
      ? [chatPermissionField(permissionMode, onPermissionModeChange)]
      : []),
    ...(onBudgetChange
      ? [
          maxTokensField({
            value: budget?.maxTokens,
            onChange: (tokens) =>
              onBudgetChange(withChatBudgetLimit(budget, "maxTokens", tokens)),
          }),
        ]
      : []),
  ];
}
