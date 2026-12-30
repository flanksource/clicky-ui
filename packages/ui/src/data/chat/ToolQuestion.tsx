import type { SessionQuestion } from "../ai/SessionViewer.input";
import { QuestionDecisionControls } from "../ai/SessionViewer.decision-controls";
import type { AnyToolPart, ToolApprovalHandler } from "./types";

/** The answer form shown in place of Approve/Deny. Answers travel as the
 *  approval's updated input, keyed by question id. */
export function ToolQuestion({
  part,
  questions,
  onApprove,
}: {
  part: AnyToolPart;
  questions: SessionQuestion[];
  onApprove: ToolApprovalHandler;
}) {
  const approvalId = "approval" in part ? part.approval?.id : undefined;
  if (!approvalId) return null;
  return (
    <div className="mt-1.5 pl-4" data-slot="tool-call-question">
      <QuestionDecisionControls
        event={{ id: part.toolCallId, kind: "tool" }}
        questions={questions}
        onDecision={async ({ allow, message, answers }) => {
          await onApprove(approvalId, allow, message, ...(answers ? [{ answers }] : []));
        }}
      />
    </div>
  );
}
