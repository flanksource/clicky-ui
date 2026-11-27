import type { ReactNode } from "react";
import type { StaticIconComponent } from "../../data/Icon";
import { Tabs } from "../../layout/Tabs";
import { cn } from "../../lib/utils";

export type JvmDiagnosticsSection = {
  id: string;
  label: string;
  icon?: StaticIconComponent;
  /** Badge on the tab, e.g. a thread or finding count; hidden when zero or absent. */
  count?: number;
  /** Rendered only while the section is active, so its queries stop when it is hidden. */
  render: () => ReactNode;
};

export type JvmDiagnosticsWorkspaceProps = {
  sections: JvmDiagnosticsSection[];
  /** Active section id; unknown ids fall back to the first section. */
  active: string;
  onActiveChange: (id: string) => void;
  /** Above the tabs, e.g. a title and `JvmStatusBar`. */
  header?: ReactNode;
  className?: string;
};

// Many sections scroll the row instead of overflowing the screen. Tabs keep their
// natural width (`shrink-0`, `nowrap`).
//
// A scroll container cannot paint over its own border, and `Tabs` draws the row's
// line as `border-b` with the active tab's 2px underline overlapping it (`-mb-px`).
// So the border is dropped and the same 1px line is an inset box-shadow in the
// border token: it is painted inside the scroller's padding box, beneath its
// children, so the active underline covers it exactly as before. `pb-px` reserves
// that 1px inside the clip region (the tabs' `-mb-px` overflow lands there), which
// keeps the row's total height unchanged.
//
// The default focus outline is drawn outside the tab and would be clipped by the
// scroller, so it is drawn inset (`outline-offset: -2px`). The scrollbar is hidden
// because a classic scrollbar would sit between the tabs and the line; the row still
// scrolls by trackpad or touch, shift+wheel, and keyboard (focusing a tab scrolls it
// into view).
const TAB_ROW_SCROLL = [
  "overflow-x-auto overflow-y-hidden border-b-0 pb-px",
  "[box-shadow:inset_0_-1px_0_0_var(--border)]",
  "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
  "[&>[role=tab]]:shrink-0 [&>[role=tab]]:whitespace-nowrap [&>[role=tab]]:focus-visible:outline-offset-[-2px]",
].join(" ");

/**
 * The full diagnostics screen for one JVM: a header, one tab per section and
 * the active section filling the remaining height. Sections are host-supplied,
 * so an app picks the built-in surfaces it supports and adds its own.
 */
export function JvmDiagnosticsWorkspace({ sections, active, onActiveChange, header, className }: JvmDiagnosticsWorkspaceProps) {
  if (sections.length === 0) throw new Error("JvmDiagnosticsWorkspace needs at least one section");
  const current = sections.find((section) => section.id === active) ?? sections[0]!;
  return (
    <div className={cn("flex h-full min-h-0 min-w-0 flex-col gap-2", className)}>
      {header}
      <Tabs
        tabs={sections.map(({ id, label, icon, count }) => ({
          id,
          label,
          ...(icon ? { icon } : {}),
          ...(count !== undefined ? { count } : {}),
        }))}
        value={current.id}
        onChange={onActiveChange}
        className={TAB_ROW_SCROLL}
      />
      <div role="tabpanel" aria-label={current.label} className="min-h-0 flex-1">
        {current.render()}
      </div>
    </div>
  );
}
