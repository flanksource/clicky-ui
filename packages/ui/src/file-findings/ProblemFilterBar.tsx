import { useEffect, useRef } from "react";
import { FilterBar } from "../components/FilterBar";
import { matchesFilterState } from "../data/test-runner/filterState";
import { emptyProblemFilters, problemType, type ProblemFilters } from "./file-review/problem-filters";
import type { Problem } from "./problem-model";
import { FINDING_SEVERITIES } from "./severity-counts";

const LABELS = { error: "Errors", warning: "Warnings", info: "Info" };

function count(problems: readonly Problem[], value: (problem: Problem) => string) {
  const counts = new Map<string, number>();
  for (const problem of problems) counts.set(value(problem), (counts.get(value(problem)) ?? 0) + 1);
  return counts;
}

/** The "N of M problems" count and the severity / issue-type filter menu over a problem list. */
export function ProblemFilterBar({
  problems,
  shown,
  filters,
  onFiltersChange,
}: {
  problems: readonly Problem[];
  shown: number;
  filters: ProblemFilters;
  onFiltersChange: (next: ProblemFilters) => void;
}) {
  const severityCounts = count(
    problems.filter((p) => matchesFilterState(problemType(p), filters.type)),
    (p) => p.severity,
  );
  const typeCounts = count(
    problems.filter((p) => matchesFilterState(p.severity, filters.severity)),
    problemType,
  );
  const types = [...new Set([...problems.map(problemType), ...filters.type.keys()])].sort();
  // The narrow layout's Apply reports every changed filter from one render, so
  // each change builds on the last one reported, not on that render's props.
  const latest = useRef(filters);
  useEffect(() => {
    latest.current = filters;
  }, [filters]);
  const change = (next: Partial<ProblemFilters>) => {
    latest.current = { ...latest.current, ...next };
    onFiltersChange(latest.current);
  };
  const active = filters.severity.size + filters.type.size;
  return (
    <div className="border-b border-border p-1 text-xs" data-problem-filters="">
      {/* Picks commit immediately (no Apply): the host owns the filter state. */}
      <FilterBar
        autoSubmit={false}
        overflowMode="wrap"
        leading={
          <span className="px-1 text-muted-foreground">
            {shown} of {problems.length} problems
          </span>
        }
        filters={[
          {
            key: "severity",
            kind: "multi",
            label: "Severity",
            options: FINDING_SEVERITIES.map((s) => ({ value: s, label: LABELS[s], count: severityCounts.get(s) ?? 0 })),
            value: Object.fromEntries(filters.severity),
            onChange: (value) => change({ severity: new Map(Object.entries(value)) as ProblemFilters["severity"] }),
          },
          {
            key: "type",
            kind: "multi",
            label: "Issue Type",
            options: types.map((type) => ({ value: type, label: type, count: typeCounts.get(type) ?? 0 })),
            value: Object.fromEntries(filters.type),
            onChange: (value) => change({ type: new Map(Object.entries(value)) }),
          },
        ]}
        trailing={
          active > 0 && (
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() => change(emptyProblemFilters())}
            >
              Clear filters
            </button>
          )
        }
      />
    </div>
  );
}
