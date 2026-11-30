// Detail-body components for the verification node adapters. Split from
// adapters.ts (react/only-export-components: a file mixing component
// declarations with the plain TestNodeAdapter/registry exports loses Fast
// Refresh). Ported from gavel's VerificationStepOutput.tsx (the checklist list
// and the CelDetails block).

import type { ReactNode } from "react";
import { Clicky } from "../Clicky";
import { JsonView } from "../JsonView";
import { ViolationLocations } from "../lint/ViolationLocations";
import { readQuery, readStepDetail, readViolation, splitExecutionDetail, waitDecidedBy, withoutQuery, withoutViolation, type WaitDetail } from "./stepKind";
import {
  ExecutionHeaderView,
  FailureCallout,
  MalformedStepDetail,
  StepFailedTestsSection,
  StepFormSection,
  StepKindSections,
  StepPendingFormSection,
  StepQuerySection,
  StepSourceSection,
} from "./stepKindViews";
import { readStepSource, withoutSource } from "./stepSource";
import {
  copyReferences,
  Expectation,
  OutcomeIcon,
  TestOutput,
  useTestRunner,
  type FixtureContext,
  type Test,
  type TestOutcome,
} from "../test-runner";

// ── Checklist: the synthesized "Acceptance criteria" node and its items ────

function checklistItemOutcome(item: Test): TestOutcome {
  if (item.failed) return "failed";
  if (item.passed) return "passed";
  return "pending";
}

function ChecklistItemRow({ item }: { item: Test }) {
  return (
    <tr className="align-top" data-checklist-item="">
      <td className="px-2 py-1.5">
        <span className="flex items-start gap-1.5">
          <OutcomeIcon outcome={checklistItemOutcome(item)} className="mt-0.5 text-sm" />
          <span className="min-w-0">{item.name}</span>
        </span>
      </td>
      <td className="px-2 py-1.5 text-muted-foreground">{item.message}</td>
    </tr>
  );
}

/** Renders every checklist item for the "Acceptance criteria" parent, or the
 *  single item itself when a leaf criterion is selected directly. */
export function ChecklistDetail({ node }: { node: Test }) {
  const items = node.children && node.children.length > 0 ? node.children : [node];
  return (
    <div className="p-density-4">
      <div className="overflow-hidden rounded-md border border-border/60">
        <table className="w-full border-collapse text-xs">
          <tbody className="divide-y divide-border/60">
            {items.map((item, index) => (
              <ChecklistItemRow key={item.task_id ?? index} item={item} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Fixture / CEL: the failing-step detail (command + CelDetails) ──────────

function readCelTrace(detail: unknown): string | undefined {
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    const value = (detail as Record<string, unknown>).cel_trace;
    if (typeof value === "string" && value.length > 0) return value;
  }
  return undefined;
}

// A command step with no CEL assertion stores the whole command result object
// in `actual` — the command/output is already rendered above, so dumping it
// again as JSON is noise. Anything a CEL expression compared is shown as-is,
// structured values included. `hasCelGate` mirrors gavel's own gate: a plain
// `context.cel_expression`, or a trace recorded in `node.detail` when the
// expression itself wasn't preserved on `context`.
function comparisonValue(hasCelGate: boolean, value: unknown): unknown {
  if (value === undefined) return undefined;
  if (hasCelGate) return value;
  if (value !== null && typeof value === "object" && !Array.isArray(value)) return undefined;
  return value;
}

// The CEL variables a detail tab already shows in full: the step's outputs (the
// Outputs tab) and its captured streams (the Stdout tab), so the variables grid
// does not repeat them.
function varsShownInTabs(node: Test, stepDetail: ReturnType<typeof readStepDetail>): Set<string> {
  const shown = new Set<string>();
  if (stepDetail.kind === "step" && stepDetail.step.outputs !== undefined) shown.add("outputs");
  if (node.log || node.stdout || node.stderr) for (const name of ["stdout", "stderr"]) shown.add(name);
  return shown;
}

// CEL detail is rendered only for a failing node: the expression and the
// values it saw are what explain the verdict.
export function CelDetails({ node }: { node: Test }) {
  if (node.passed) return null;
  const context = node.context as FixtureContext | undefined;
  const stepDetail = readStepDetail(node.detail);
  const shown = varsShownInTabs(node, stepDetail);
  const vars = Object.fromEntries(Object.entries(context?.cel_vars ?? {}).filter(([name]) => !shown.has(name)));
  const expression = readCelTrace(node.detail) || context?.cel_expression;
  const hasCelGate = !!expression;
  const expected = comparisonValue(hasCelGate, context?.expected);
  const actual = comparisonValue(hasCelGate, context?.actual);
  const hasComparison = expected !== undefined || actual !== undefined;
  if (!expression && Object.keys(vars).length === 0 && !hasComparison) return null;
  const wait = stepDetail.kind === "step" ? stepDetail.step.wait : undefined;
  const checkLabel = wait && wait.outcome !== "satisfied" ? waitDecidedBy(wait) : "expression";
  return (
    <Expectation
      check={expression}
      checkLabel={checkLabel}
      vars={vars}
      expected={expected}
      actual={actual}
    />
  );
}

// The texts explaining a failure, most specific first. A text already contained
// in another (a wait cause that the result message embeds) is not repeated.
function failureTexts(...candidates: (string | undefined)[]): string[] {
  const texts = candidates.filter((text): text is string => !!text);
  return texts.filter((text, i) => !texts.some((other, j) => j !== i && other.includes(text) && (other.length > text.length || j < i)));
}

function FailureMessage({ node, cause, error }: { node: Test; cause: string | undefined; error: string | undefined }) {
  const runner = useTestRunner();
  const texts = failureTexts(cause, node.message, error);
  if (texts.length === 0) return null;
  if (!(node.failed || node.timed_out || cause)) return <p className="whitespace-pre-wrap break-words text-sm">{texts.join("\n")}</p>;
  // The same places on disk the Copy details brief cites, so the copied failure points at its evidence too.
  const references = copyReferences(runner.adapters.resolveCopy(node, runner));
  return <FailureCallout title={node.timed_out ? "Step timed out" : "Step failed"} texts={texts} references={references} />;
}

export type FixtureDetailProps = {
  node: Test;
  renderWait?: (wait: WaitDetail) => ReactNode;
  /** The answerable form of a step waiting on a person (`node.waiting`); the host owns the prompt it answers. */
  renderPendingPrompt?: (node: Test) => ReactNode;
  /** Where the host serves a file the step attached (`detail.files[].path`); required to preview them. */
  fileUrl?: (path: string) => string;
};

export function FixtureDetail({ node, renderWait, renderPendingPrompt, fileUrl }: FixtureDetailProps) {
  const context = node.context as FixtureContext | undefined;
  const command = context?.command ?? node.command;
  const cwd = context?.cwd ?? node.work_dir;
  const stepDetail = readStepDetail(node.detail);
  const violation = readViolation(node.detail);
  const query = readQuery(node.detail);
  const { header, rest } = splitExecutionDetail(node.detail);
  // A typed step shows its own sections, so the raw block keeps only what they don't cover.
  const rawDetail = withoutQuery(withoutViolation(withoutSource(stepDetail.kind === "step" ? splitExecutionDetail(stepDetail.step.rest).rest : rest)));
  const pendingForm = node.waiting === true && renderPendingPrompt ? renderPendingPrompt(node) : null;
  return (
    <div className="space-y-4 p-density-4" data-fixture-detail="">
      <ExecutionHeaderView header={header} {...(stepDetail.kind === "step" ? { stepKind: stepDetail.step.step.kind } : {})} />
      {pendingForm != null && <StepPendingFormSection>{pendingForm}</StepPendingFormSection>}
      <FailureMessage node={node} cause={stepDetail.kind === "step" ? stepDetail.step.wait?.cause : undefined} error={header.error} />
      {stepDetail.kind === "step" && stepDetail.step.step.kind === "test" && <StepFailedTestsSection node={node} />}
      {query.kind === "query" && <StepQuerySection query={query.query} />}
      {query.kind === "invalid" && <MalformedStepDetail error={query.error} />}
      {command && query.kind !== "query" && (
        <div className="min-w-0 space-y-1" data-step-section="command">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Command</div>
          <code className="block overflow-x-auto whitespace-pre rounded bg-muted px-2 py-1.5 text-xs">
            {command}
          </code>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
            {cwd && <span>in {cwd}</span>}
            {typeof context?.exit_code === "number" && (
              <span className={context.exit_code === 0 ? undefined : "text-red-600"}>
                exit {context.exit_code}
              </span>
            )}
          </div>
        </div>
      )}
      {stepDetail.kind === "step" && stepDetail.step.view && (
        <div className="min-w-0 space-y-1" data-step-section="view">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Response</div>
          <Clicky data={stepDetail.step.view} />
        </div>
      )}
      {stepDetail.kind === "step" && stepDetail.step.form && <StepFormSection form={stepDetail.step.form} />}
      {violation.kind === "violation" && violation.violation.locations.length > 0 && (
        <div className="min-w-0" data-step-section="locations">
          <ViolationLocations locations={violation.violation.locations} workDir={node.work_dir} />
        </div>
      )}
      {violation.kind === "invalid" && <MalformedStepDetail error={violation.error} />}
      <TestOutput node={node} />
      <CelDetails node={node} />
      {(node.failed || node.pending) && <StepSourceSection result={readStepSource(node.detail)} />}
      {stepDetail.kind === "step" && <StepKindSections step={stepDetail.step} {...(renderWait ? { renderWait } : {})} {...(fileUrl ? { fileUrl } : {})} />}
      {stepDetail.kind === "invalid" && <MalformedStepDetail error={stepDetail.error} />}
      {rawDetail != null && (
        <details className="text-muted-foreground" data-raw-detail="">
          <summary className="cursor-pointer text-[10px] uppercase tracking-wide">Raw detail</summary>
          <div className="mt-1 text-foreground">
            <JsonView data={rawDetail} />
          </div>
        </details>
      )}
    </div>
  );
}
