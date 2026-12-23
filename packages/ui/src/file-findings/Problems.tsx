import { useMemo, useState, type ReactNode } from "react";
import { diagnosticKeys } from "../data/diagnostics/diagnostic-identity";
import { ProblemRow } from "../data/diagnostics/ProblemRow";
import { useProblemExpansion } from "../data/diagnostics/use-problem-expansion";
import { Icon } from "../data/Icon";
import { UiBraces, UiFileCode } from "../icons";
import { cn } from "../lib/utils";
import type { DropdownMenuItem } from "../overlay/DropdownMenu";
import { emptyProblemFilters, matchesProblemFilters, type ProblemFilters } from "./file-review/problem-filters";
import { ProblemFilterBar } from "./ProblemFilterBar";
import {
  compareProblems,
  documentSections,
  locationLabel,
  spansDocuments,
  type Problem,
  type ProblemLocation,
  type ProblemSection,
} from "./problem-model";
import { ProblemsSummary } from "./ProblemsSummary";
import { SeverityCounts } from "./SeverityCounts";

export type ProblemsProps<T extends Problem = Problem> = {
  problems: readonly T[];
  /** One section per file or JSON document. */
  groupByDocument?: boolean | undefined;
  /** Adds an `openLabel` action to every problem that has a location. */
  onOpen?: ((problem: T, location: ProblemLocation) => void) | undefined;
  openLabel?: string | undefined;
  /** Makes each section header open its file or document. */
  onOpenDocument?: ((location: ProblemLocation) => void) | undefined;
  getActions?: ((problem: T) => DropdownMenuItem[]) | undefined;
  /** Shown when a problem is expanded, e.g. the source or value it is about. */
  renderDetail?: ((problem: T) => ReactNode) | undefined;
  emptyText?: string | undefined;
  /** Folds the list to one line of severity counts and the worst problem. */
  collapsible?: boolean | undefined;
  /** Whether a collapsible list starts expanded. */
  defaultOpen?: boolean | undefined;
  /** Names a collapsible list on its summary line. */
  title?: string | undefined;
} & (
  | { filters: ProblemFilters; onFiltersChange: (next: ProblemFilters) => void }
  | { filters?: undefined; onFiltersChange?: undefined }
);

type ItemProps<T extends Problem> = Pick<ProblemsProps<T>, "onOpen" | "openLabel" | "getActions" | "renderDetail"> & {
  problem: T;
  showDocument: boolean;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
};

function ProblemItem<T extends Problem>({
  problem,
  showDocument,
  expanded,
  onExpandedChange,
  onOpen,
  openLabel = "Go to location",
  getActions,
  renderDetail,
}: ItemProps<T>) {
  const { location } = problem;
  return (
    <li
      data-problem-line={location?.kind === "file" ? location.line : undefined}
      data-problem-path={location?.kind === "jsonpath" ? location.jsonPath : undefined}
    >
      <ProblemRow
        message={problem.message}
        severity={problem.severity}
        metadata={`${problem.source} ${problem.rule ?? ""}`}
        location={location ? <span title={locationLabel(location, true)}>{locationLabel(location, showDocument)}</span> : ""}
        expanded={expanded}
        onExpandedChange={onExpandedChange}
        actions={[
          ...(onOpen && location ? [{ label: openLabel, onSelect: () => onOpen(problem, location) }] : []),
          { label: "Copy description", onSelect: () => void navigator.clipboard.writeText(problem.message) },
          ...(getActions?.(problem) ?? []),
        ]}
      >
        {location?.kind === "jsonpath" && (
          <code className="block break-all font-mono" data-problem-json-path="">
            {location.jsonPath}
          </code>
        )}
        {renderDetail?.(problem)}
      </ProblemRow>
    </li>
  );
}

function DocumentHeader({
  document,
  problems,
  onOpen,
}: {
  document: NonNullable<ProblemSection<unknown>["document"]>;
  problems: readonly Problem[];
  onOpen: ((location: ProblemLocation) => void) | undefined;
}) {
  const { name, location } = document;
  const className = "flex w-full min-w-0 items-center gap-2 border-b border-border bg-muted/30 px-2 py-1 text-left text-xs font-medium";
  const content = (
    <>
      <Icon icon={location.kind === "file" ? UiFileCode : UiBraces} className="shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate font-mono">{name}</span>
      <SeverityCounts findings={problems} />
    </>
  );
  if (!onOpen) return <div className={className}>{content}</div>;
  return (
    <button type="button" title={`Open ${name}`} onClick={() => onOpen(location)} className={cn(className, "hover:bg-muted")}>
      {content}
    </button>
  );
}

function useProblemFilters<T extends Problem>(props: ProblemsProps<T>) {
  const [local, setLocal] = useState(emptyProblemFilters);
  return props.filters ? ([props.filters, props.onFiltersChange] as const) : ([local, setLocal] as const);
}

/**
 * Lint violations and other problems, each attached to a file position, a
 * JSONPath, or nothing, listed worst first with severity and issue-type filters.
 */
export function Problems<T extends Problem = Problem>(props: ProblemsProps<T>) {
  const { problems, groupByDocument = false, onOpenDocument, emptyText = "No problems." } = props;
  const { collapsible = false, title = "Problems" } = props;
  const [filters, setFilters] = useProblemFilters(props);
  const [open, setOpen] = useState(props.defaultOpen ?? false);
  const entries = useMemo(() => {
    const keys = diagnosticKeys(problems.map((p) => [p.source, p.rule, p.severity, p.message, p.location]));
    return problems.map((problem, index) => ({ problem, key: keys[index]! }));
  }, [problems]);
  const keys = useMemo(() => entries.map((entry) => entry.key), [entries]);
  const [expanded, setExpanded] = useProblemExpansion(keys);
  const shown = entries.filter(({ problem }) => matchesProblemFilters(problem, filters));
  const sections: ProblemSection<(typeof entries)[number]>[] = groupByDocument
    ? documentSections(shown, (entry) => entry.problem.location)
    : [{ key: "", entries: shown }];
  const showDocument = !groupByDocument && spansDocuments(problems);

  const list = (section: (typeof sections)[number]) => (
    <ul>
      {[...section.entries]
        .sort((a, b) => compareProblems(a.problem, b.problem))
        .map(({ problem, key }) => (
          <ProblemItem
            key={key}
            problem={problem}
            showDocument={showDocument}
            expanded={expanded.includes(key)}
            onExpandedChange={(open) => setExpanded((current) => (open ? [...current, key] : current.filter((id) => id !== key)))}
            onOpen={props.onOpen}
            openLabel={props.openLabel}
            getActions={props.getActions}
            renderDetail={props.renderDetail}
          />
        ))}
    </ul>
  );

  const body = () => (
    <>
      <ProblemFilterBar problems={problems} shown={shown.length} filters={filters} onFiltersChange={setFilters} />
      {shown.length === 0 ? (
        <p className="p-6 text-center text-xs text-muted-foreground">
          {problems.length ? "No problems match the current filters." : emptyText}
        </p>
      ) : (
        sections.map((section) =>
          section.document ? (
            <section key={section.key} data-problem-document={section.document.name}>
              <DocumentHeader document={section.document} problems={section.entries.map((e) => e.problem)} onOpen={onOpenDocument} />
              {list(section)}
            </section>
          ) : (
            <div key={section.key}>{list(section)}</div>
          ),
        )
      )}
    </>
  );

  if (!collapsible) return body();
  return (
    <div className="rounded-md border border-border" data-problems-collapsible="">
      <ProblemsSummary title={title} problems={problems} emptyText={emptyText} open={open} onToggle={() => setOpen(!open)} />
      {open && problems.length > 0 && <div className="border-t border-border">{body()}</div>}
    </div>
  );
}
