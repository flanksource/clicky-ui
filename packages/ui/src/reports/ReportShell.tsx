import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "../lib/utils";
import { Tabs } from "../layout/Tabs";
import { Workspace, type WorkspacePaneSpec } from "../layout/Workspace";

export type ReportTab = {
  id: string;
  label: ReactNode;
  content: ReactNode;
};

export type ReportShellProps = {
  tabs: ReportTab[];
  /** Id of the visible tab. Must match one of `tabs`. */
  active: string;
  onSelect: (id: string) => void;
  /** Rendered at the end of the tab bar (menus, print/export buttons). Hidden when printing. */
  actions?: ReactNode;
  className?: string;
};

function validate(tabs: ReportTab[], active: string) {
  if (tabs.length === 0) throw new Error("ReportShell needs at least one tab");
  const ids = new Set<string>();
  for (const tab of tabs) {
    if (ids.has(tab.id)) throw new Error(`ReportShell tab id "${tab.id}" is duplicated`);
    ids.add(tab.id);
  }
  if (!ids.has(active)) {
    throw new Error(`ReportShell active tab "${active}" matches no tab; expected one of: ${[...ids].join(", ")}`);
  }
}

/**
 * Tabbed report frame on {@link Workspace}: a tab bar with an `actions` slot above panels that all
 * stay mounted (inactive ones are `hidden`, so their state, scroll and form input survive tab
 * switches). The tab strip scrolls and the bar wraps on narrow screens; printing drops the chrome and
 * prints the active panel only.
 */
export function ReportShell({ tabs, active, onSelect, actions, className }: ReportShellProps) {
  validate(tabs, active);
  const idPrefix = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const offsets = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = offsets.current.get(active) ?? 0;
  }, [active]);
  const panes: WorkspacePaneSpec[] = [
    {
      id: "report",
      location: "center",
      label: "Report",
      showHeader: false,
      collapsible: false,
      contentClassName: "overflow-hidden",
      content: (
        <div className="flex h-full min-h-0 flex-col print:block print:h-auto">
          <nav
            aria-label="Report"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-2 print:hidden"
          >
            <Tabs
              className="min-w-0 flex-1 border-b-0"
              tabs={tabs.map(({ id, label }) => ({ id, label }))}
              value={active}
              onChange={onSelect}
              idPrefix={idPrefix}
              aria-label="Report sections"
            />
            {actions ? <div className="ml-auto flex shrink-0 items-center gap-1">{actions}</div> : null}
          </nav>
          <div
            ref={scroller}
            onScroll={(event) => offsets.current.set(active, event.currentTarget.scrollTop)}
            className="min-h-0 flex-1 overflow-auto print:overflow-visible"
          >
            {tabs.map((tab) => (
              <div
                key={tab.id}
                role="tabpanel"
                id={`${idPrefix}-panel-${tab.id}`}
                aria-labelledby={`${idPrefix}-tab-${tab.id}`}
                hidden={tab.id !== active}
              >
                {tab.content}
              </div>
            ))}
          </div>
        </div>
      ),
    },
  ];
  return (
    <Workspace
      className={cn("report-shell print:h-auto print:overflow-visible", className)}
      panes={panes}
      maximizable={false}
    />
  );
}
