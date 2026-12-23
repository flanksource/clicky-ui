import { useMemo, useState, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Icon, type StaticIconComponent } from "../Icon";
import {
  UiBrain,
  UiChevronDown,
  UiSparkles,
  UiUserCircle,
  UiWarningTriangle,
} from "../../icons";
import {
  getSessionAction,
  type SessionEvent,
  type SessionTone,
} from "./SessionViewer.model";
import { SESSION_TONES } from "./session-tones";
import type { SessionEventGroup } from "./SessionViewer.grouping";
import { EventMetadata, RawEventBlock } from "./SessionViewer.row-metadata";
import { formatEventRange } from "./SessionViewer.row-time";
import { ToolBody } from "./SessionViewer.tool-row";
import { jsonMessageFields } from "./SessionViewer.input";
import { MarkdownToolInput } from "./SessionViewer.tool-details";
import type { SessionToolDecision } from "./SessionViewer";
import { Markdown } from "../Markdown";
import { MessageFilePart } from "../chat/MessageFilePart";
import { EstimatedToolCost } from "./SessionViewer.tool-cost";
import { SessionRowTokens } from "./SessionViewer.tokens";
import {
  TOUCH_ROW_GAP,
  TOUCH_TARGET,
  TOUCH_TARGET_ABOVE,
} from "./SessionViewer.touch";

export function SessionRow({
  event,
  initialPrompt = false,
  initialPromptSummary,
  last,
  defaultExpanded,
  showRowMetadata = false,
  showEstimatedToolCost = false,
  showRaw = false,
  renderMessageBadge,
  onPendingToolDecision,
}: {
  event: SessionEvent;
  initialPrompt?: boolean;
  initialPromptSummary?: string;
  last: boolean;
  defaultExpanded: boolean;
  showRowMetadata?: boolean;
  showEstimatedToolCost?: boolean;
  showRaw?: boolean;
  renderMessageBadge?: ((event: SessionEvent) => ReactNode) | undefined;
  onPendingToolDecision?:
    | ((decision: SessionToolDecision) => Promise<void> | void)
    | undefined;
}) {
  if (event.kind === "user") {
    return (
      <UserRow
        event={event}
        initialPrompt={initialPrompt}
        {...(initialPromptSummary ? { initialPromptSummary } : {})}
        showRowMetadata={showRowMetadata}
        showRaw={showRaw}
      />
    );
  }

  const visual = eventVisual(event);
  return (
    <li
      data-event-kind={event.kind}
      className={cn(
        "relative flex gap-density-2 pb-density-3 last:pb-0 @min-[48rem]/session-viewer:gap-density-3 @min-[48rem]/session-viewer:pb-density-4",
        TOUCH_ROW_GAP,
      )}
    >
      {!last && (
        <span
          aria-hidden
          className="absolute bottom-0 left-[10px] top-[22px] w-px bg-border"
        />
      )}
      <span
        className={cn(
          "relative z-[1] flex h-[21px] w-[21px] shrink-0 items-center justify-center rounded-full",
          SESSION_TONES[visual.tone].disc,
        )}
      >
        <Icon icon={visual.icon} className="h-3 w-3" />
      </span>
      <div className="min-w-0 flex-1 pt-px">
        <EventBody
          event={event}
          visual={visual}
          defaultExpanded={defaultExpanded}
          messageBadge={
            event.kind === "assistant" ? renderMessageBadge?.(event) : undefined
          }
          onPendingToolDecision={onPendingToolDecision}
          showEstimatedToolCost={showEstimatedToolCost}
        />
        {showRowMetadata && <EventMetadata event={event} />}
        <SessionRowTokens event={event} />
        {showRaw && event.raw !== undefined && (
          <RawEventBlock raw={event.raw} />
        )}
      </div>
    </li>
  );
}

export function WaitGroupRow({
  group,
  last,
  defaultExpanded,
  showRowMetadata = false,
  showEstimatedToolCost = false,
  showRaw = false,
  renderMessageBadge,
  onPendingToolDecision,
}: {
  group: SessionEventGroup;
  last: boolean;
  defaultExpanded: boolean;
  showRowMetadata?: boolean;
  showEstimatedToolCost?: boolean;
  showRaw?: boolean;
  renderMessageBadge?: ((event: SessionEvent) => ReactNode) | undefined;
  onPendingToolDecision?:
    | ((decision: SessionToolDecision) => Promise<void> | void)
    | undefined;
}) {
  const [open, setOpen] = useState(false);
  const visual = getSessionAction("Wait");
  const first = group.representative;
  const final = group.events[group.events.length - 1] ?? first;
  const label = `Wait × ${group.count}`;
  const metadataEvent = { ...first };
  delete metadataEvent.timestamp;
  delete metadataEvent.toolState;
  delete metadataEvent.approval;
  metadataEvent.pending = false;
  const timestampLabel = formatEventRange(first.timestamp, final.timestamp);

  return (
    <li
      data-event-kind="tool"
      data-event-group="wait"
      className={cn(
        "relative flex gap-density-2 pb-density-3 last:pb-0 @min-[48rem]/session-viewer:gap-density-3 @min-[48rem]/session-viewer:pb-density-4",
        TOUCH_ROW_GAP,
      )}
    >
      {!last && (
        <span
          aria-hidden
          className="absolute bottom-0 left-[10px] top-[22px] w-px bg-border"
        />
      )}
      <span
        className={cn(
          "relative z-[1] flex h-[21px] w-[21px] shrink-0 items-center justify-center rounded-full",
          SESSION_TONES[visual.tone].disc,
        )}
      >
        <Icon icon={visual.icon} className="h-3 w-3" />
      </span>
      <div className="min-w-0 flex-1 pt-px">
        <div data-tool-header className="flex items-center gap-1.5">
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? "Collapse" : "Expand"} ${label}`}
            onClick={() => setOpen((value) => !value)}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-foreground",
              TOUCH_TARGET,
            )}
          >
            <span className="font-medium text-foreground">{label}</span>
            <Icon
              icon={UiChevronDown}
              className={cn(
                "ml-auto size-3 shrink-0 text-muted-foreground transition-transform",
                open && "rotate-180",
              )}
            />
          </button>
          {showEstimatedToolCost && !open && (
            <EstimatedToolCost events={group.events} />
          )}
        </div>
        {showRowMetadata && (
          <EventMetadata
            event={metadataEvent}
            {...(timestampLabel ? { timestampLabel } : {})}
          />
        )}
        {open && (
          <ol className="relative mt-density-3 border-l border-border pl-density-3">
            {group.events.map((event, index) => (
              <SessionRow
                key={event.id}
                event={event}
                last={index === group.events.length - 1}
                defaultExpanded={defaultExpanded}
                showRowMetadata={showRowMetadata}
                showEstimatedToolCost={showEstimatedToolCost}
                showRaw={showRaw}
                renderMessageBadge={renderMessageBadge}
                onPendingToolDecision={onPendingToolDecision}
              />
            ))}
          </ol>
        )}
        {open && showEstimatedToolCost && (
          <EstimatedToolCost events={group.events} detailed />
        )}
      </div>
    </li>
  );
}

// The prompt's first visible line without its markdown block marker, so a
// long prompt collapses to one readable line; HTML comments never render.
function firstPromptLine(text: string | undefined): string | undefined {
  const line = text
    ?.replace(/<!--[\s\S]*?-->/g, "")
    .split("\n")
    .map((candidate) => candidate.replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+\.\s+)?/, "").trim())
    .find(Boolean);
  return line || undefined;
}

function UserRow({
  event,
  initialPrompt,
  initialPromptSummary,
  showRowMetadata,
  showRaw,
}: {
  event: SessionEvent;
  initialPrompt: boolean;
  initialPromptSummary?: string;
  showRowMetadata: boolean;
  showRaw: boolean;
}) {
  const promptSummary = initialPrompt
    ? initialPromptSummary || firstPromptLine(event.text)
    : undefined;
  const [expanded, setExpanded] = useState(!promptSummary);
  return (
    <li
      data-event-kind="user"
      className="relative flex justify-end pb-density-4 last:pb-0"
    >
      <div
        className={cn(
          "flex max-w-full items-start gap-density-2 @min-[48rem]/session-viewer:gap-density-3",
          !initialPrompt && "@min-[48rem]/session-viewer:max-w-[85%]",
        )}
      >
        <div className="min-w-0">
          {promptSummary ? (
            <button
              type="button"
              aria-label={`Initial prompt · ${promptSummary}`}
              aria-expanded={expanded}
              onClick={() => setExpanded((open) => !open)}
              className="block w-full min-w-0 max-w-full text-right"
            >
              <span className="mb-0.5 block text-xs font-medium text-muted-foreground">
                Initial prompt
              </span>
              <span className="flex items-center gap-2 rounded-lg px-density-3 py-density-2 text-left text-sm text-foreground hover:underline">
                <span className="min-w-0 flex-1 truncate font-medium" title={promptSummary}>
                  {promptSummary}
                </span>
                <Icon
                  icon={UiChevronDown}
                  className={cn(
                    "size-3.5 shrink-0 transition-transform",
                    expanded && "rotate-180",
                  )}
                />
              </span>
            </button>
          ) : (
            <button
              type="button"
              aria-label={
                initialPrompt
                  ? "Toggle initial prompt message"
                  : "Toggle user message"
              }
              aria-expanded={expanded}
              onClick={() => setExpanded((open) => !open)}
              className={cn(
                "mb-0.5 flex w-full items-center justify-end gap-1 text-right text-xs font-medium text-muted-foreground hover:text-foreground",
                TOUCH_TARGET_ABOVE,
              )}
            >
              {initialPrompt ? "Initial prompt" : "You"}
              <Icon
                icon={UiChevronDown}
                className={cn(
                  "size-3 shrink-0 transition-transform",
                  expanded && "rotate-180",
                )}
              />
            </button>
          )}
          {expanded && (
            <div
              className={cn(
                "min-w-0 break-words rounded-lg px-density-3 py-density-2 text-left text-sm leading-relaxed",
                initialPrompt
                  ? "text-foreground"
                  : "bg-accent text-accent-foreground",
              )}
            >
              {event.file ? (
                <MessageFilePart part={event.file} />
              ) : (
                event.text && <Markdown text={event.text} />
              )}
            </div>
          )}
          {showRowMetadata && <EventMetadata event={event} align="right" />}
          <SessionRowTokens event={event} />
          {showRaw && event.raw !== undefined && (
            <RawEventBlock raw={event.raw} align="right" />
          )}
        </div>
        <span
          className={cn(
            "relative z-[1] flex h-[21px] w-[21px] shrink-0 items-center justify-center rounded-full",
            SESSION_TONES.slate.disc,
          )}
        >
          <Icon icon={UiUserCircle} className="h-3 w-3" />
        </span>
      </div>
    </li>
  );
}

interface EventVisual {
  icon: StaticIconComponent;
  tone: SessionTone;
  label: string;
  summaryOnly: boolean;
}

// Base visuals per event kind. A row's `icon`/`tone` fields (set for a
// `verified`/`verify_failed` system row — see SessionViewer.model.ts) override
// these defaults; eventVisual applies that override uniformly below rather
// than special-casing it inside the switch.
function baseEventVisual(event: SessionEvent): EventVisual {
  switch (event.kind) {
    case "tool": {
      const action = getSessionAction(event.tool ?? "");
      return {
        icon: action.icon,
        tone: action.tone,
        label: action.label,
        summaryOnly: action.summaryOnly ?? false,
      };
    }
    case "user":
      return {
        icon: UiUserCircle,
        tone: "slate",
        label: "User",
        summaryOnly: false,
      };
    case "system":
      return {
        icon: UiSparkles,
        tone: "slate",
        label: "System",
        summaryOnly: false,
      };
    case "assistant":
      return {
        icon: UiSparkles,
        tone: "indigo",
        label: "Assistant",
        summaryOnly: false,
      };
    case "thinking":
      return {
        icon: UiBrain,
        tone: "slate",
        label: "Thinking",
        summaryOnly: false,
      };
    case "error":
      return {
        icon: UiWarningTriangle,
        tone: "rose",
        label: "Error",
        summaryOnly: false,
      };
  }
}

function eventVisual(event: SessionEvent): EventVisual {
  const base = baseEventVisual(event);
  return {
    ...base,
    icon: event.icon ?? base.icon,
    tone: event.tone ?? base.tone,
  };
}

function EventBody({
  event,
  visual,
  defaultExpanded,
  messageBadge,
  onPendingToolDecision,
  showEstimatedToolCost,
}: {
  event: SessionEvent;
  visual: EventVisual;
  defaultExpanded: boolean;
  showEstimatedToolCost: boolean;
  messageBadge?: ReactNode;
  onPendingToolDecision?:
    | ((decision: SessionToolDecision) => Promise<void> | void)
    | undefined;
}) {
  if (event.kind === "tool")
    return (
      <ToolBody
        event={event}
        visual={visual}
        defaultExpanded={defaultExpanded}
        onPendingToolDecision={onPendingToolDecision}
        showEstimatedToolCost={showEstimatedToolCost}
      />
    );
  if (event.kind === "thinking") return <ThinkingBody event={event} />;
  if (event.kind === "error") return <ErrorBody event={event} />;
  if (event.kind === "system") return <SystemBody event={event} />;
  return <MessageBody event={event} badge={messageBadge} />;
}

function MessageBody({
  event,
  badge,
}: {
  event: SessionEvent;
  badge?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  const structured = useMemo(() => jsonMessageFields(event.text), [event.text]);
  const preview = structured?.fields[0]?.text ?? event.text;
  return (
    <div className="min-w-0">
      <button
        type="button"
        aria-label="Toggle assistant message"
        aria-expanded={expanded}
        onClick={() => setExpanded((open) => !open)}
        className={cn(
          "mb-0.5 flex w-full min-w-0 items-center gap-1.5 text-left text-xs font-medium text-muted-foreground hover:text-foreground",
          TOUCH_TARGET_ABOVE,
        )}
      >
        {badge}
        <span className="shrink-0">Agent</span>
        {!expanded && preview && (
          <span className="min-w-0 flex-1 truncate font-normal">
            {preview.trim().split("\n", 1)[0]}…
          </span>
        )}
        <Icon
          icon={UiChevronDown}
          className={cn(
            "ml-auto size-3 shrink-0 transition-transform",
            expanded && "rotate-180",
          )}
        />
      </button>
      {expanded && (
        <div className="min-w-0 whitespace-pre-wrap break-words text-sm font-medium leading-relaxed text-foreground">
          {event.file && <MessageFilePart part={event.file} />}
          {structured ? (
            <MarkdownToolInput fields={structured.fields} input={structured.input} />
          ) : (
            event.text && <Markdown text={event.text} />
          )}
        </div>
      )}
    </div>
  );
}

function SystemBody({ event }: { event: SessionEvent }) {
  const [open, setOpen] = useState(false);
  const preview = event.text?.split("\n", 1)[0] ?? "System instructions";
  return (
    <div className="not-prose text-xs text-muted-foreground">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-start gap-1.5 text-left hover:text-foreground"
      >
        <span className="shrink-0 font-medium text-foreground">System</span>
        <span className="min-w-0 flex-1 truncate">{preview}</span>
        <Icon
          icon={UiChevronDown}
          className={cn(
            "mt-0.5 size-3 shrink-0 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div className="mt-1.5 whitespace-pre-wrap break-words  bg-muted/20 px-density-3 py-density-2 leading-relaxed">
          {event.text && <Markdown text={event.text} />}
        </div>
      )}
    </div>
  );
}

// Reasoning shows its text directly — truncated to one line, click to expand.
function ThinkingBody({ event }: { event: SessionEvent }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="not-prose">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-start gap-1.5 text-left text-xs italic leading-relaxed text-muted-foreground hover:text-foreground"
      >
        <span
          className={cn(
            "min-w-0 flex-1",
            open ? "whitespace-pre-wrap break-words" : "truncate",
          )}
        >
          {event.text}
        </span>
        <Icon
          icon={UiChevronDown}
          className={cn(
            "mt-0.5 size-3 shrink-0 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
    </div>
  );
}

function ErrorBody({ event }: { event: SessionEvent }) {
  const [open, setOpen] = useState(true);
  return (
    <div>
      <button
        type="button"
        aria-label="Toggle error details"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="mb-1 flex w-full items-center gap-1 text-left text-xs font-medium text-rose-700 [[data-theme=dark]_&]:text-rose-300"
      >
        Error
        <Icon
          icon={UiChevronDown}
          className={cn(
            "ml-auto size-3 shrink-0 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-density-3 py-1.5 text-xs text-rose-700 [[data-theme=dark]_&]:border-rose-500/30 [[data-theme=dark]_&]:bg-rose-500/10 [[data-theme=dark]_&]:text-rose-300">
          {event.text}
        </div>
      )}
    </div>
  );
}
