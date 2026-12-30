import { questionsFromToolInput, type SessionQuestion } from "../ai/SessionViewer.input";
import { QUESTION_TOOLS } from "./tool-render/known-tools";
import { toolPartName, type AnyToolPart } from "./types";

/** The questions a call is waiting on a person to answer; empty for any other
 *  call, for one whose questions cannot be read, and where nobody can answer. */
export function pendingQuestions(part: AnyToolPart, answerable: boolean): SessionQuestion[] {
  if (!answerable || part.state !== "approval-requested" || !QUESTION_TOOLS.has(toolPartName(part))) return [];
  const questions = questionsFromToolInput(part.input as Record<string, unknown> | undefined);
  if (new Set(questions.map(({ id }) => id)).size !== questions.length) return [];
  return questions.map((question) => ({
    ...question,
    text: question.context ? `${question.text} (${question.context})` : question.text,
    isOther: true,
  }));
}
