import { useMemo } from "react";
import type { HighlightedLine } from "../../data/code-highlight";
import { HighlightedTokens } from "../../data/HighlightedTokens";
import type { DropdownMenuItem } from "../../overlay/DropdownMenu";
import { Problems } from "../Problems";
import { findingProblem } from "../problem-model";
import type { FileFinding } from "../types";
import { SEVERITY_MARK, squiggleUnder } from "./marks";
import type { ProblemFilters } from "./problem-filters";

/** The finding's lines with three either side, the range itself squiggled. */
function SourceContext({
  finding,
  lines,
  tokens,
}: {
  finding: FileFinding;
  lines: readonly string[];
  tokens: readonly HighlightedLine[] | null;
}) {
  if (finding.line > lines.length) return <p role="alert">Source location is outside this file.</p>;
  const end = finding.endLine ?? finding.line;
  const first = Math.max(1, finding.line - 3);
  return (
    <ol data-problem-context="block" className="overflow-x-auto border-l border-border bg-muted/20 py-1 font-mono text-xs leading-5">
      {lines.slice(first - 1, Math.min(lines.length, end + 3)).map((text, index) => {
        const line = first + index;
        return (
          <li key={line} className="grid min-w-max grid-cols-[2.5rem_1fr] gap-2 pr-2">
            <span className="select-none text-right text-muted-foreground">{line}</span>
            <code
              className="whitespace-pre"
              style={line >= finding.line && line <= end ? squiggleUnder(SEVERITY_MARK[finding.severity].stroke) : undefined}
            >
              <HighlightedTokens tokens={tokens?.[line - 1]} content={text || " "} />
            </code>
          </li>
        );
      })}
    </ol>
  );
}

export function ProblemsList({
  source,
  tokens,
  findings,
  filters,
  onFiltersChange,
  onOpen,
  openLabel,
  getFindingActions,
}: {
  source: string;
  tokens: readonly HighlightedLine[] | null;
  findings: readonly FileFinding[];
  filters: ProblemFilters;
  onFiltersChange: (next: ProblemFilters) => void;
  onOpen: (finding: FileFinding) => void;
  openLabel: string;
  getFindingActions?: ((finding: FileFinding) => DropdownMenuItem[]) | undefined;
}) {
  const lines = useMemo(() => source.split("\n"), [source]);
  const problems = useMemo(() => findings.map(findingProblem), [findings]);
  return (
    <Problems
      problems={problems}
      filters={filters}
      onFiltersChange={onFiltersChange}
      onOpen={({ finding }) => onOpen(finding)}
      openLabel={openLabel}
      getActions={getFindingActions && (({ finding }) => getFindingActions(finding))}
      renderDetail={({ finding }) => <SourceContext finding={finding} lines={lines} tokens={tokens} />}
      emptyText="No problems in this file."
    />
  );
}
