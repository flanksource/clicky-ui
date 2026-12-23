import { Icon } from "../data/Icon";
import { UiCheck, UiChevronDown, UiChevronRight } from "../icons";
import { compareProblems, locationLabel, type Problem } from "./problem-model";
import { SeverityCounts } from "./SeverityCounts";

const LINE = "flex min-h-8 w-full min-w-0 items-center gap-2 px-2 py-1 text-left text-xs";

/**
 * The single line a collapsible problem list folds to: severity counts and the
 * worst problem. With no problems it says so and cannot be expanded.
 */
export function ProblemsSummary({
  title,
  problems,
  emptyText,
  open,
  onToggle,
}: {
  title: string;
  problems: readonly Problem[];
  emptyText: string;
  open: boolean;
  onToggle: () => void;
}) {
  const worst = [...problems].sort(compareProblems)[0];
  if (!worst) {
    return (
      <div className={LINE}>
        <Icon icon={UiCheck} className="shrink-0 text-muted-foreground" />
        <span className="shrink-0 font-medium">{title}</span>
        <span className="min-w-0 truncate text-muted-foreground">{emptyText}</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-expanded={open}
      title={open ? undefined : worst.message}
      onClick={onToggle}
      className={`${LINE} hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [@media(pointer:coarse)]:min-h-11`}
    >
      <Icon icon={open ? UiChevronDown : UiChevronRight} className="shrink-0 text-muted-foreground" />
      <span className="shrink-0 font-medium">{title}</span>
      <SeverityCounts findings={problems} />
      {!open && (
        <>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{worst.message}</span>
          {worst.location && (
            <span className="hidden max-w-[40%] shrink-0 truncate font-mono text-muted-foreground sm:block">
              {locationLabel(worst.location, true)}
            </span>
          )}
        </>
      )}
    </button>
  );
}
