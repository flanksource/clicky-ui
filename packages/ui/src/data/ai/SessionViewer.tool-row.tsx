import { useState, type ReactNode } from "react";
import { UiChevronDown } from "../../icons";
import { cn } from "../../lib/utils";
import { CodeBlock } from "../CodeBlock";
import { Icon } from "../Icon";
import {
  questionsFromApproval,
  questionsFromToolInput,
  answersFromToolResponse,
  markdownToolFields,
  shellCommand,
  summarizeToolInput,
  toolDiff,
  toolInputParams,
} from "./SessionViewer.input";
import type { SessionEvent } from "./SessionViewer.model";
import { ApprovalBadge } from "./SessionViewer.row-metadata";
import {
  DetailBlock,
  DiffBlock,
  InlineParams,
  MarkdownToolInput,
  QuestionCard,
  ResponseBlock,
} from "./SessionViewer.tool-details";
import { hasApprovalBody } from "./approval-request";
import { TypedApprovalBody } from "./SessionViewer.approval-body";
import {
  PendingDecisionControls,
  QuestionDecisionControls,
} from "./SessionViewer.decision-controls";
import type { SessionToolDecision } from "./SessionViewer";
import { EstimatedToolCost } from "./SessionViewer.tool-cost";
import { TOUCH_TARGET } from "./SessionViewer.touch";
import { PathText } from "../PathText";

const PATH_TOOLS = new Set(["Read", "Write", "Edit", "MultiEdit", "NotebookEdit"]);

/** Pins what is being approved above its buttons, so a short window never shows
 *  Allow without it. A long command scrolls in the space a short window has left
 *  after the page's own bars and those buttons, so it never covers them. */
const PINNED_REQUEST =
  "sticky top-0 z-10 max-h-[clamp(2.5rem,100dvh-18rem,30dvh)] overflow-y-auto bg-background [[data-theme=dark]_&]:bg-[var(--clicky-bg-subtle)]";

export function ToolBody({
  event,
  visual,
  defaultExpanded,
  showEstimatedToolCost = false,
  onPendingToolDecision,
}: {
  event: SessionEvent;
  visual: { label: string; summaryOnly: boolean };
  defaultExpanded: boolean;
  showEstimatedToolCost?: boolean;
  onPendingToolDecision?:
    | ((decision: SessionToolDecision) => Promise<void> | void)
    | undefined;
}) {
  const summary = summarizeToolInput(
    event.tool ?? "",
    event.toolInput,
    event.cwd,
  );
  const command = shellCommand(event.tool ?? "", event.toolInput);
  const needsImmediateAttention =
    event.tool === "AskUserQuestion" ||
    event.approvalKind === "question" ||
    (event.pending === true && hasApprovalBody(event.approvalRequest));
  const [open, setOpen] = useState(defaultExpanded || needsImmediateAttention);
  const cost = showEstimatedToolCost ? (
    <EstimatedToolCost events={[event]} />
  ) : null;
  const costFooter = showEstimatedToolCost ? (
    <EstimatedToolCost events={[event]} detailed />
  ) : null;
  const deciding = event.pending === true && onPendingToolDecision !== undefined;
  const hasDetail =
    event.toolResponse !== undefined ||
    (command === undefined && event.toolInput !== undefined) ||
    (showEstimatedToolCost && event.estimatedCost !== undefined);

  if (event.tool === "AskUserQuestion" || event.approvalKind === "question") {
    return (
      <QuestionToolBody
        event={event}
        visual={visual}
        onDecision={onPendingToolDecision}
        cost={cost}
        costFooter={costFooter}
        open={open}
        onToggle={() => setOpen((value) => !value)}
      />
    );
  }

  if (event.pending && hasApprovalBody(event.approvalRequest)) {
    return (
      <div className="not-prose">
        <div data-tool-header className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Toggle approval details"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-foreground"
          >
            <span className="shrink-0 font-medium text-foreground">
              {visual.label}
            </span>
            <ApprovalBadge event={event} />
            <span className="ml-auto">{cost}</span>
            <Icon
              icon={UiChevronDown}
              className={cn(
                "size-3 shrink-0 text-muted-foreground transition-transform",
                open && "rotate-180",
              )}
            />
          </button>
        </div>
        {open && (
          <>
            <TypedApprovalBody
              event={event}
              request={event.approvalRequest}
              onDecision={onPendingToolDecision}
            />
            {costFooter}
          </>
        )}
      </div>
    );
  }

  if (command !== undefined) {
    return (
      <div className="not-prose">
        <div
          data-tool-header
          role={hasDetail ? "button" : undefined}
          tabIndex={hasDetail ? 0 : undefined}
          aria-expanded={hasDetail ? open : undefined}
          aria-label={hasDetail ? "Toggle response" : undefined}
          onClick={hasDetail ? () => setOpen((value) => !value) : undefined}
          onKeyDown={
            hasDetail
              ? (keyEvent) => {
                  if (keyEvent.key === "Enter" || keyEvent.key === " ") {
                    keyEvent.preventDefault();
                    setOpen((value) => !value);
                  }
                }
              : undefined
          }
          className={cn(
            "flex items-start gap-1.5",
            hasDetail && TOUCH_TARGET,
            hasDetail &&
              "cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            deciding && PINNED_REQUEST,
          )}
        >
          <div
            data-shell-command
            data-clamped={hasDetail && !open}
            className={cn(
              "min-w-0 flex-1",
              hasDetail && !open && "max-h-12 overflow-hidden",
            )}
          >
            <CodeBlock bare language="bash" source={command} />
          </div>
          <ApprovalBadge event={event} />
          {cost}
          {hasDetail && (
            <Icon
              icon={UiChevronDown}
              className={cn(
                "size-3 shrink-0 text-muted-foreground transition-transform",
                open && "rotate-180",
              )}
            />
          )}
        </div>
        {open && hasDetail && (
          <div className="relative mt-1.5">
            {event.toolResponse !== undefined && (
              <ResponseBlock response={event.toolResponse} />
            )}
            {costFooter}
          </div>
        )}
        {event.pending && onPendingToolDecision && (
          <PendingDecisionControls
            event={event}
            request={event.approvalRequest}
            onDecision={onPendingToolDecision}
          />
        )}
      </div>
    );
  }

  const params = toolInputParams(event.tool ?? "", event.toolInput, event.cwd);
  const diff = toolDiff(event.tool ?? "", event.toolInput);
  const markdownFields = markdownToolFields(event.toolInput, event.tool);
  const header = (
    <>
      {visual.summaryOnly && summary ? (
        PATH_TOOLS.has(event.tool ?? "") ? (
          <PathText path={summary} className="font-mono text-xs text-foreground" />
        ) : (
          <span className="min-w-0 truncate font-mono text-xs text-foreground ">
            {summary}
          </span>
        )
      ) : (
        <span className="shrink-0 font-medium text-foreground">
          {visual.label}
        </span>
      )}
      {diff && (
        <span className="shrink-0 font-mono text-xs">
          {diff.added > 0 && (
            <span className="text-emerald-600 [[data-theme=dark]_&]:text-emerald-400">
              +{diff.added}
            </span>
          )}
          {diff.removed > 0 && (
            <span className="ml-1 text-rose-600 [[data-theme=dark]_&]:text-rose-400">
              -{diff.removed}
            </span>
          )}
        </span>
      )}
      <ApprovalBadge event={event} />
      {params.length > 0 && <InlineParams params={params} />}
    </>
  );

  return (
    <div className="not-prose">
      <div
        data-tool-header
        className={cn("flex items-center gap-1.5", deciding && PINNED_REQUEST)}
      >
        {hasDetail ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-foreground",
              TOUCH_TARGET,
            )}
          >
            {header}
            <Icon
              icon={UiChevronDown}
              className={cn(
                "ml-auto size-3 shrink-0 text-muted-foreground transition-transform",
                open && "rotate-180",
              )}
            />
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {header}
          </div>
        )}
        {cost}
      </div>

      {open && hasDetail && (
        <div className="relative mt-1.5 space-y-1.5">
          {diff ? (
            <DiffBlock diff={diff} />
          ) : markdownFields.length > 0 && event.toolInput ? (
            <MarkdownToolInput fields={markdownFields} input={event.toolInput} />
          ) : (
            event.toolInput !== undefined && (
              <DetailBlock
                language="json"
                source={JSON.stringify(event.toolInput, null, 2)}
              />
            )
          )}
          {event.toolResponse !== undefined && (
            <ResponseBlock response={event.toolResponse} />
          )}
          {costFooter}
        </div>
      )}
      {event.pending && onPendingToolDecision && (
        <PendingDecisionControls
          event={event}
          request={event.approvalRequest}
          onDecision={onPendingToolDecision}
        />
      )}
    </div>
  );
}

function QuestionToolBody({
  event,
  visual,
  onDecision,
  cost,
  costFooter,
  open,
  onToggle,
}: {
  event: SessionEvent;
  visual: { label: string };
  cost: ReactNode;
  costFooter: ReactNode;
  open: boolean;
  onToggle: () => void;
  onDecision?:
    | ((decision: SessionToolDecision) => Promise<void> | void)
    | undefined;
}) {
  const typedQuestions = event.approvalRequest?.questions;
  const questions = typedQuestions?.length
    ? questionsFromApproval(typedQuestions)
    : questionsFromToolInput(event.toolInput);
  const answers = answersFromToolResponse(event.toolResponse, questions);
  const answerable = event.pending ? onDecision : undefined;
  const summary = summarizeToolInput(
    event.tool ?? "",
    event.toolInput,
    event.cwd,
  );

  return (
    <div className="not-prose">
      <div data-tool-header className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="Toggle question details"
          aria-expanded={open}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-foreground"
        >
          <span className="shrink-0 font-medium text-foreground">
            {visual.label}
          </span>
          <ApprovalBadge event={event} />
          {summary && questions.length !== 1 && (
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {summary}
            </span>
          )}
          <span className="ml-auto">{cost}</span>
          <Icon
            icon={UiChevronDown}
            className={cn(
              "size-3 shrink-0 text-muted-foreground transition-transform",
              open && "rotate-180",
            )}
          />
        </button>
      </div>
      {open && (
        <div className="mt-1.5 space-y-1.5">
          {questions.length > 0 ? (
            // The form asks the questions itself.
            !answerable && questions.map((question, index) => (
              <QuestionCard
                key={`${question.id}-${index}`}
                question={question}
                index={index}
                answer={answers.get(question.id)}
              />
            ))
          ) : event.toolInput ? (
            <DetailBlock
              language="json"
              source={JSON.stringify(event.toolInput, null, 2)}
            />
          ) : null}
          {event.toolResponse !== undefined && (questions.length === 0 || answers.size < questions.length) && (
            <div className="space-y-1">
              <div className="text-[11px] font-medium uppercase text-muted-foreground">
                Answer
              </div>
              <ResponseBlock response={event.toolResponse} />
            </div>
          )}
          {answerable && (
            <QuestionDecisionControls
              event={event}
              request={event.approvalRequest}
              questions={questions}
              onDecision={answerable}
            />
          )}
          {costFooter}
        </div>
      )}
    </div>
  );
}
