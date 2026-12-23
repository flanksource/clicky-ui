import { matchesFilterState, type FilterState } from "../../data/test-runner/filterState";
import type { Problem } from "../problem-model";
import type { LintSeverity } from "../types";

/** Controlled include/exclude/neutral filters, persisted by the host. */
export type ProblemFilters = {
  severity: FilterState<LintSeverity>;
  type: FilterState<string>;
};
export function emptyProblemFilters(): ProblemFilters {
  return { severity: new Map(), type: new Map() };
}
export function problemType(problem: Pick<Problem, "rule" | "source">): string {
  return problem.rule || problem.source;
}
/** Whether a problem passes the Problems severity and issue-type filters. */
export function matchesProblemFilters(problem: Pick<Problem, "severity" | "rule" | "source">, filters: ProblemFilters): boolean {
  return matchesFilterState(problem.severity, filters.severity) && matchesFilterState(problemType(problem), filters.type);
}
